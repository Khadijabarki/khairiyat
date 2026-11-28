"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  FunctionResponseScheduling,
  GoogleGenAI,
  Modality,
  type FunctionCall,
  type LiveServerMessage,
  type Session,
} from "@google/genai";
import { AudioPlayer, MicStream } from "@/lib/live-audio";
import { HELPLINES, detectByKeywords, getRule, type SafetyRule } from "@/lib/safety";
import { devanagariToRoman } from "@/lib/transliterate";
import LanguageSwitch from "./i18n/LanguageSwitch";
import { useLang } from "./i18n/LangProvider";
import { TALK_LANG_COOKIE } from "@/lib/i18n";
import { MAX_TALK_MINUTES, RING_MINUTES } from "@/lib/call-rules";
import { englishClock, urduClock } from "@/lib/time";
import { TIPS_EN } from "@/lib/safety-tips-en";
import IncomingCall from "./talk/IncomingCall";
import ParentMessage from "./talk/ParentMessage";
import PhoneSetup from "./talk/PhoneSetup";
import { isolate } from "@/lib/urdu-names";
import BackLink from "./ui/BackLink";
import { CallIcon } from "./ui/Icon";

// An emergency or worry noticed during the call.
// source "ai" = the AI called raise_alert; "keywords" = our backup keyword check caught it.
export type RaisedAlert = { rule: SafetyRule; reason: string; source: "ai" | "keywords" };

type Status = "idle" | "message" | "connecting" | "listening" | "speaking" | "ending" | "done" | "error";

export type Turn = { role: "ammi" | "khairiyat"; text: string };

// Text shown inside the big circle for each state. Kept short so it always fits
// inside the circle on small phones ("خیریت" is already shown in the header).
const STATUS_TEXT: Record<Status, [en: string, ur: string]> = {
  idle: ["Talk", "بات کریں"],
  message: ["Listen…", "پیغام سنیں…"],
  connecting: ["Connecting…", "رابطہ ہو رہا ہے…"],
  listening: ["Listening…", "سن رہی ہے…"],
  speaking: ["Speaking…", "بول رہی ہے…"],
  ending: ["Goodbye…", "اللہ حافظ…"],
  done: ["Goodbye", "اللہ حافظ"],
  error: ["Try again", "دوبارہ کوشش کریں"],
};

const MAX_CALL_MS = MAX_TALK_MINUTES * 60 * 1000; // end the call automatically after this long

type Props = {
  talkToken: string; // secret part of this parent's talk link; proves the requests come from their screen
  nickname: string; // used in the instruction to Gemini, e.g. "Ammi"
  nicknameUr: string; // shown on screen, e.g. "امی"
  childNameUr: string; // shown on screen, e.g. "علی"
  childPhone: string; // for the "call your son/daughter" button; empty = no button
  vapidPublicKey: string; // lets this phone sign up for calls (Web Push); public, not a secret
  canSendMessage: boolean; // the "voice message to your child" button works (off in the demo and the dashboard view)
  showAll: boolean; // demo, or opened from the dashboard: show every button, so the family sees the whole screen
  viewOnly: boolean; // opened from a real family's dashboard: the screen is only shown, nothing on it acts
  nameEn: string; // the names for the English screen
  childNameEn: string;
  backHref: string | null; // set only for the signed-in family of this person
};

// Incoming-call helpers: call ids are UUIDs; ?call=<id> is read from the page address.
const isCallId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
const noSubscribe = () => () => {};
// A call that has already ended (the notification was opened late) must not ring.
const hasEnded = (until: unknown) => typeof until === "number" && until > 0 && Date.now() >= until;
const readUntilParam = (): number => Number(new URLSearchParams(window.location.search).get("until")) || 0;
const readCallParam = (): string | null => {
  const id = new URLSearchParams(window.location.search).get("call");
  return isCallId(id) && !hasEnded(readUntilParam()) ? id : null;
};

// Name of the channel that browser tabs use to tell each other a call has started.
const CALL_CHANNEL = "khairiyat-call";

export default function TalkScreen(props: Props) {
  const { talkToken, nickname, childPhone, vapidPublicKey, canSendMessage, showAll, viewOnly } = props;
  const { lang, t } = useLang();
  const ur = lang === "ur";
  const parentName = isolate(ur ? props.nicknameUr : props.nameEn);
  const childName = isolate(ur ? props.childNameUr : props.childNameEn);
  const [messageBusy, setMessageBusy] = useState(false); // recording a message for the family
  const [status, setStatus] = useState<Status>("idle");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [errorText, setErrorText] = useState<[en: string, ur: string] | null>(null);
  const [alerts, setAlerts] = useState<RaisedAlert[]>([]);
  const alertsRef = useRef<RaisedAlert[]>([]);
  // Whether this call's summary reached the family: shown on screen after the call.
  const [summaryState, setSummaryState] = useState<"none" | "sent" | "failed">("none");
  const summarySentRef = useRef(false);
  // A call that is ringing on this screen right now. It comes either from the notification
  // (the page opens with ?call=<id>) or, if the app is already open, from the background worker.
  const callFromLink = useSyncExternalStore(noSubscribe, readCallParam, () => null);
  const [callFromWorker, setCallFromWorker] = useState<string | null>(null);
  const [workerUntil, setWorkerUntil] = useState(0); // when that call stops ringing
  // Calls already answered, put off or ended here: they must never ring again on this screen.
  const dealtWithRef = useRef(new Set<string>());
  const [handledCall, setHandledCall] = useState<string | null>(null);
  // Looking only: a ringing call is never shown here, so it can't be answered or put off.
  const ringing = callFromWorker ?? (callFromLink && callFromLink !== handledCall ? callFromLink : null);
  const incomingCallId = viewOnly ? null : ringing;

  // Everything that belongs to the call that is running right now.
  const sessionRef = useRef<Session | null>(null);
  const micRef = useRef<MicStream | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turnsRef = useRef<Turn[]>([]);
  // The family's voice message while it is playing. finish(true) = heard to the end.
  const voiceRef = useRef<{ audio: HTMLAudioElement; finish: (heard: boolean) => void } | null>(null);
  // True if the phone blocked automatic sound, so a "play" button is needed.
  const [voiceBlocked, setVoiceBlocked] = useState(false);

  // Every call gets a new number. Anything from an older call (a late message,
  // a connection that finishes after the call was cancelled) is ignored and closed.
  // This guarantees only ONE call, and one voice, can ever be active on this page.
  const callIdRef = useRef(0);
  const activeRef = useRef(false); // true from the button press until the call ends
  const channelRef = useRef<BroadcastChannel | null>(null);
  const answeredCallRef = useRef<string | null>(null); // the answered call now being talked on
  const clockOffsetRef = useRef(0); // server clock minus this phone's clock

  // Adds transcribed text to the conversation, joining pieces from the same speaker.
  // Any Hindi-script words are turned into Roman Urdu first (e.g. "सब" -> "sab").
  function addText(role: Turn["role"], rawText: string) {
    const text = devanagariToRoman(rawText);
    const list = turnsRef.current;
    const last = list[list.length - 1];
    if (last && last.role === role) {
      list[list.length - 1] = { role, text: last.text + text };
    } else {
      list.push({ role, text });
    }
    setTurns([...list]);
  }

  // Records an emergency or worry once per call (the AI and the keyword check
  // may both notice the same thing; the family should get one alert, not two),
  // and tells the server right away so the family is alerted during the call.
  function raiseAlert(rule: SafetyRule, reason: string, source: RaisedAlert["source"]) {
    if (alertsRef.current.some((a) => a.rule.id === rule.id)) return;
    alertsRef.current = [...alertsRef.current, { rule, reason, source }];
    setAlerts(alertsRef.current);

    // Fire and forget: the call continues even if this request is slow or fails.
    fetch("/api/alert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ talkToken, category: rule.id, reason, source }),
    }).catch(() => {});
  }

  // The AI called its raise_alert tool. Show help, then tell the AI it worked.
  // WHEN_IDLE: the AI then goes on to comfort the parent and give the safety advice.
  // (SILENT was tested and made the AI stop talking after an alert, which is unsafe.)
  function handleToolCalls(calls: FunctionCall[]) {
    const responses = calls.map((call) => {
      // Asked the time: answer with Pakistan time by the server's clock.
      if (call.name === "abhi_ka_waqt") {
        const now = new Date(Date.now() + clockOffsetRef.current);
        return { id: call.id, name: call.name, response: { waqt: urduClock(now), english: englishClock(now) } };
      }
      const args = (call.args ?? {}) as { category?: string; reason?: string };
      const rule = call.name === "raise_alert" ? getRule(String(args.category)) : undefined;
      if (rule) raiseAlert(rule, String(args.reason ?? ""), "ai");
      return {
        id: call.id,
        name: call.name,
        response: rule ? { ok: true, shownOnScreen: true } : { ok: false, error: "unknown category" },
        scheduling: FunctionResponseScheduling.WHEN_IDLE,
      };
    });
    sessionRef.current?.sendToolResponse({ functionResponses: responses });
  }

  // Handles audio, text and tool calls arriving from Gemini for call number `callId`.
  function handleMessage(callId: number, msg: LiveServerMessage) {
    if (callId !== callIdRef.current) return; // message from an old call: ignore

    if (msg.toolCall?.functionCalls?.length) handleToolCalls(msg.toolCall.functionCalls);

    const content = msg.serverContent;
    if (!content) return;

    if (content.interrupted) playerRef.current?.interrupt();

    for (const part of content.modelTurn?.parts ?? []) {
      if (part.inlineData?.data) playerRef.current?.play(part.inlineData.data);
    }

    if (content.inputTranscription?.text) {
      addText("ammi", content.inputTranscription.text);
      // Backup safety check on what the parent has said in this turn so far.
      const lastTurn = turnsRef.current[turnsRef.current.length - 1];
      for (const rule of detectByKeywords(lastTurn.text)) raiseAlert(rule, "", "keywords");
    }
    if (content.outputTranscription?.text) addText("khairiyat", content.outputTranscription.text);
  }

  // Stops the current call completely: microphone, speaker, connection and timer.
  // Bumping callIdRef also cancels a call that is still connecting.
  function releaseCall() {
    callIdRef.current += 1;
    activeRef.current = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    voiceRef.current?.finish(false);
    micRef.current?.stop();
    sessionRef.current?.close();
    playerRef.current?.close();
    timerRef.current = null;
    micRef.current = null;
    sessionRef.current = null;
    playerRef.current = null;
    // Tell the family's dashboard this call is over (keepalive: also while the page closes).
    const callId = answeredCallRef.current;
    answeredCallRef.current = null;
    if (callId) {
      fetch("/api/call/respond", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ talkToken, callId, action: "end" }),
      }).catch(() => {});
    }
  }

  // Sends the conversation to the server, which makes and saves the family summary
  // (only the summary and scores are saved, never this transcript).
  // It runs ONCE per call, however the call ends: the end button, a dropped connection,
  // the time limit, or the page being closed. keepalive lets the request finish
  // even while the page is closing.
  async function sendSummary(keepalive: boolean): Promise<boolean> {
    if (summarySentRef.current) return true;
    if (!turnsRef.current.some((t) => t.role === "ammi" && t.text.trim())) return false; // the parent said nothing
    summarySentRef.current = true;
    try {
      const res = await fetch("/api/checkin/finish", {
        method: "POST",
        keepalive,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          talkToken,
          turns: turnsRef.current,
          alerts: alertsRef.current.map((a) => ({ category: a.rule.id, reason: a.reason, source: a.source })),
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  function fail(message: [en: string, ur: string]) {
    releaseCall();
    setErrorText(message);
    setStatus("error");
    // Whatever was said before the connection dropped still reaches the family.
    sendSummary(false).then((ok) => setSummaryState(ok ? "sent" : "none"));
  }

  // Plays the family's voice message, if one is waiting, before Khairiyat starts talking
  // (so the microphone never picks it up). Returns true if it was heard to the end.
  // Any problem is ignored: the daily conversation matters more.
  async function playFamilyMessage(isCurrent: () => boolean): Promise<boolean> {
    const post = (body: object) =>
      fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ talkToken, ...body }),
        signal: AbortSignal.timeout(6000),
      });
    try {
      const res = await post({});
      if (!res.ok) return false;
      const { message } = (await res.json()) as { message: { id: string; mimeType: string; audio: string } | null };
      if (!message || !isCurrent()) return false;

      setStatus("message");
      const audio = new Audio(`data:${message.mimeType};base64,${message.audio}`);
      const heard = await new Promise<boolean>((resolve) => {
        const finish = (ok: boolean) => {
          voiceRef.current = null;
          audio.onended = audio.onerror = null;
          audio.pause();
          setVoiceBlocked(false);
          resolve(ok);
        };
        voiceRef.current = { audio, finish };
        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);
        audio.play().catch(() => {
          if (voiceRef.current?.audio === audio) setVoiceBlocked(true);
        });
      });
      if (heard) post({ heardId: message.id }).catch(() => {});
      return heard;
    } catch {
      return false;
    }
  }

  async function start() {
    if (viewOnly || activeRef.current) return; // looking only, or already in a call (e.g. a double click)
    activeRef.current = true;
    const callId = ++callIdRef.current;
    const isCurrent = () => callId === callIdRef.current;

    setErrorText(null);
    setStatus("connecting");
    turnsRef.current = [];
    setTurns([]);
    alertsRef.current = [];
    summarySentRef.current = false;
    setSummaryState("none");
    setAlerts([]);

    // Tell other open Khairiyat tabs to end their call, so two voices never play together.
    channelRef.current?.postMessage("call-started");

    try {
      // Prepare the speaker first (it must happen right after the button press).
      const player = new AudioPlayer();
      playerRef.current = player;
      await player.resume();
      player.onSpeakingChange = (speaking) => {
        if (isCurrent()) setStatus(speaking ? "speaking" : "listening");
      };

      // A voice message from the family is played before the conversation.
      const heardMessage = await playFamilyMessage(isCurrent);
      if (!isCurrent()) return; // cancelled while the message was playing
      setStatus("connecting");

      // 1. Ask our server for a one-time token (the real API key stays on the server).
      const res = await fetch("/api/live-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ talkToken }),
      });
      if (!isCurrent()) return; // cancelled while waiting
      if (!res.ok) throw new Error(`Token request failed (${res.status})`);
      const data: { token: string; model: string; now?: number } = await res.json();
      clockOffsetRef.current = data.now ? data.now - Date.now() : 0;

      // 2. Connect to Gemini Live with the token.
      const ai = new GoogleGenAI({ apiKey: data.token, httpOptions: { apiVersion: "v1alpha" } });
      const session = await ai.live.connect({
        model: data.model,
        config: { responseModalities: [Modality.AUDIO] },
        callbacks: {
          onmessage: (msg) => handleMessage(callId, msg),
          onerror: () => {
            if (isCurrent()) fail(["The connection dropped. Please try again.", "رابطہ ٹوٹ گیا۔ دوبارہ کوشش کریں۔"]);
          },
          onclose: (e) => {
            if (isCurrent() && e.code !== 1000) fail(["The connection ended. Please try again.", "رابطہ ختم ہو گیا۔ دوبارہ کوشش کریں۔"]);
          },
        },
      });
      if (!isCurrent()) {
        session.close(); // the call was cancelled while connecting: close this late connection
        return;
      }
      sessionRef.current = session;

      // 3. Start the microphone and stream it to Gemini.
      const mic = new MicStream();
      await mic.start((chunk) => {
        if (isCurrent()) {
          sessionRef.current?.sendRealtimeInput({ audio: { data: chunk, mimeType: "audio/pcm;rate=16000" } });
        }
      });
      if (!isCurrent()) {
        mic.stop();
        return;
      }
      micRef.current = mic;

      // 4. Ask Khairiyat to greet first, like a phone call.
      const note = heardMessage
        ? " Abhi unhon ne apne bachay ka voice message suna hai (tum ne nahi suna, is liye us mein kya kaha gaya yeh mat banao)."
        : "";
      session.sendClientContent({
        turns: [{ role: "user", parts: [{ text: `(${nickname} ne baat shuru ki hai.${note} Salam kar ke pyar se haal poocho.)` }] }],
        turnComplete: true,
      });

      setStatus("listening");
      timerRef.current = setTimeout(() => end(), MAX_CALL_MS);
    } catch (err) {
      if (!isCurrent()) return;
      // Log only the error type: never the message (it could contain the session token)
      // and never the conversation, to keep it private.
      console.error("Call failed:", err instanceof Error ? err.name : "unknown error");
      const micDenied = err instanceof DOMException && err.name === "NotAllowedError";
      fail(
        micDenied
          ? ["The microphone isn't allowed. Please allow it in the browser.", "مائیک کی اجازت نہیں ملی۔ براؤزر میں مائیک کی اجازت دیں۔"]
          : ["Could not connect. Please try again in a little while.", "ابھی رابطہ نہیں ہو سکا۔ تھوڑی دیر بعد کوشش کریں۔"]
      );
    }
  }

  async function end() {
    if (!activeRef.current) return;
    releaseCall();
    setStatus("ending");
    const hadConversation = turnsRef.current.some((t) => t.role === "ammi");
    const ok = await sendSummary(false);
    setSummaryState(!hadConversation ? "none" : ok ? "sent" : "failed");
    setStatus("done");
  }

  // If the app is already open when a call comes in, the background worker tells this page.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const { type, callId, until } = event.data ?? {};
      if (!isCallId(callId)) return;
      if (type === "incoming-call" && !activeRef.current && !hasEnded(until)) {
        setWorkerUntil(Number(until) || 0);
        setCallFromWorker(callId);
      }
      if (type === "call-ended") {
        dealtWithRef.current.add(callId);
        setCallFromWorker((current) => (current === callId ? null : current));
        if (new URLSearchParams(window.location.search).get("call") === callId) {
          setHandledCall(callId);
          window.history.replaceState(null, "", window.location.pathname);
        }
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => navigator.serviceWorker?.removeEventListener("message", onMessage);
  }, []);

  // An unanswered call stops ringing by itself. Nothing is sent to the server, so the
  // scheduler treats it as "not answered" and tries again.
  useEffect(() => {
    if (!incomingCallId) return;
    // Counted from when the call was made, not from when this screen opened.
    const until = callFromWorker ? workerUntil : readUntilParam();
    const longest = RING_MINUTES * 60 * 1000;
    const remaining = until ? Math.min(longest, Math.max(0, until - Date.now())) : longest;
    const timer = setTimeout(() => {
      setCallFromWorker(null);
      setHandledCall(callFromLink);
      window.history.replaceState(null, "", window.location.pathname);
    }, remaining);
    return () => clearTimeout(timer);
  }, [incomingCallId, callFromLink, callFromWorker, workerUntil]);

  // Opened (or brought back) while a call is still ringing, e.g. after pressing "back" and
  // opening the app again: ask the server and show the call.
  useEffect(() => {
    if (viewOnly) return;
    let left = false;
    async function check() {
      if (document.visibilityState !== "visible" || activeRef.current) return;
      try {
        const res = await fetch("/api/call/current", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ talkToken }),
        });
        if (!res.ok) return;
        const { call } = (await res.json()) as { call: { callId: string; until: number } | null };
        if (left || !call || activeRef.current || !isCallId(call.callId) || dealtWithRef.current.has(call.callId)) return;
        if (hasEnded(call.until)) return;
        setWorkerUntil(call.until);
        setCallFromWorker(call.callId);
      } catch {
        // Offline: the notification still reaches the phone.
      }
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      left = true;
      document.removeEventListener("visibilitychange", check);
    };
  }, [talkToken, viewOnly]);

  // Tells the server how the parent responded to the call, and clears ?call= from the address.
  function respondToCall(action: "answer" | "decline") {
    const callId = incomingCallId;
    setCallFromWorker(null);
    setHandledCall(callFromLink);
    window.history.replaceState(null, "", window.location.pathname);
    if (!callId) return;
    dealtWithRef.current.add(callId);
    // Stop other open tabs and clear the ringing notification on this device straight away.
    channelRef.current?.postMessage({ type: "call-ended", callId });
    navigator.serviceWorker?.ready
      .then((registration) => registration.getNotifications({ tag: "khairiyat-call" }))
      .then((list) => list.forEach((notification) => notification.close()))
      .catch(() => {});
    fetch("/api/call/respond", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ talkToken, callId, action }),
    }).catch(() => {});
  }

  function answerCall() {
    answeredCallRef.current = incomingCallId;
    respondToCall("answer");
    start(); // the tap on "Answer" also lets the browser use the microphone and speaker
  }

  // Runs once when the page opens:
  // - listens for "a call started in another tab" and ends this tab's call if so
  // - releases the microphone and connection when the page is closed or left
  useEffect(() => {
    const channel = new BroadcastChannel(CALL_CHANNEL);
    channel.onmessage = (event: MessageEvent) => {
      const message = event.data;
      if (message === "call-started") {
        if (activeRef.current) end();
      } else if (message?.type === "call-ended" && isCallId(message.callId)) {
        // Answered or put off in another tab: stop ringing here.
        dealtWithRef.current.add(message.callId);
        setCallFromWorker((current) => (current === message.callId ? null : current));
        if (new URLSearchParams(window.location.search).get("call") === message.callId) {
          setHandledCall(message.callId);
          window.history.replaceState(null, "", window.location.pathname);
        }
      }
    };
    channelRef.current = channel;

    // Page closed or left in the middle of a call: still send the summary, then stop everything.
    const onPageHide = () => {
      if (activeRef.current) sendSummary(true);
      releaseCall();
    };
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      channel.close();
      channelRef.current = null;
      if (activeRef.current) sendSummary(true);
      releaseCall();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once; the functions only use refs
  }, []);

  const inCall = status === "listening" || status === "speaking" || status === "connecting" || status === "message";
  const lastKhairiyat = [...turns].reverse().find((t) => t.role === "khairiyat");
  // The most recent urgent alert decides the red help panel; worries are listed in a small note.
  const urgent = [...alerts].reverse().find((a) => a.rule.level === "urgent");
  const concerns = alerts.filter((a) => a.rule.level === "concern");
  // An intruder needs the police (15); everything else goes to Rescue 1122.
  const helpline = urgent?.rule.id === "intruder" ? HELPLINES.police : HELPLINES.rescue;

  return (
    // Layout from top to bottom: header, big circle, what Khairiyat just said, end button, footer.
    // Everything fits on one screen so Ammi never has to scroll.
    //
    // Responsive sizing: sizes use clamp() and min() so they grow and shrink smoothly with the
    // screen, from small phones (~320px wide) to tablets and laptops. Circles also look at the
    // screen height (dvh), so they fit on short phones and in landscape.
    <main
      lang={lang}
      dir={ur ? "rtl" : "ltr"}
      className={`${ur ? "font-urdu " : ""}flex min-h-dvh flex-col items-center bg-cream bg-gradient-to-b from-sage-soft via-cream to-cream px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] text-stone-800`}
    >
      {incomingCallId && !inCall && (
        <IncomingCall childName={childName} onAnswer={answerCall} onLater={() => respondToCall("decline")} />
      )}

      <header className="w-full max-w-2xl text-center">
        {/* Language choice; hidden during a conversation so nothing distracts. */}
        {(status === "idle" || status === "done" || status === "error") && !messageBusy && (
          <div className="flex items-start justify-between gap-2 font-sans">
            {props.backHref ? <BackLink href={props.backHref} label={t("Back", "واپس")} /> : <span />}
            <LanguageSwitch lang={lang} cookie={TALK_LANG_COOKIE} />
          </div>
        )}
        <h1 className="font-urdu text-[clamp(2rem,9vw,2.75rem)] leading-[2] text-emerald-800">خیریت</h1>
        <p className="text-[clamp(1rem,4.2vw,1.2rem)] leading-[2.2] text-stone-600">
          {t(`Assalam o alaikum ${parentName}! ${childName} asked how you are.`, `السلام علیکم ${parentName}! ${childName} نے آپ کا حال پوچھا ہے۔`)}
        </p>
      </header>

      <section className="mt-3 flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-[clamp(0.75rem,3dvh,1.5rem)]">
        {!inCall ? (
          <button
            onClick={start}
            aria-disabled={viewOnly}
            disabled={status === "ending" || messageBusy}
            className="flex size-[max(9rem,min(66vw,40dvh,18rem))] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-[#1c422e] ring-[10px] ring-emerald-100 px-6 text-center text-[clamp(1.5rem,min(9vw,6.5dvh),3rem)] leading-[1.9] text-balance text-white shadow-2xl transition active:scale-95 disabled:opacity-60"
          >
            {status === "done" ? t("Talk again", "پھر بات کریں") : t(...STATUS_TEXT[status === "error" ? "error" : "idle"])}
          </button>
        ) : (
          // Smaller circle during the call, so the words below have room.
          <div
            className={`flex size-[max(7.5rem,min(46vw,28dvh,13rem))] shrink-0 items-center justify-center rounded-full px-4 text-center text-[clamp(1.05rem,min(5.5vw,4dvh),1.75rem)] leading-[1.9] whitespace-nowrap text-white shadow-2xl ${
              status === "speaking" ? "animate-pulse bg-emerald-500" : "bg-emerald-700"
            }`}
          >
            {t(...STATUS_TEXT[status])}
          </div>
        )}

        {/* The family's voice message is playing. */}
        {status === "message" && (
          <div role="status" className="w-full max-w-xl rounded-3xl border border-emerald-300 bg-white p-4 text-center shadow">
            <p className="text-[clamp(1.3rem,6vw,1.75rem)] leading-[2.1] text-emerald-900">💌 {t(`A message from ${childName}`, `${childName} کا پیغام آیا ہے`)}</p>
            <div className="mt-2 flex flex-col items-center gap-2">
              {voiceBlocked && (
                <button
                  onClick={() => voiceRef.current?.audio.play().then(() => setVoiceBlocked(false)).catch(() => {})}
                  className="rounded-full bg-emerald-700 px-8 py-2 text-[clamp(1.2rem,5.5vw,1.5rem)] leading-[2] text-white shadow-lg active:scale-95"
                >
                  ▶️ {t("Play the message", "پیغام سنیں")}
                </button>
              )}
              <button
                onClick={() => voiceRef.current?.finish(false)}
                className="px-4 text-[clamp(1rem,4.2vw,1.15rem)] leading-[2.2] text-stone-600 underline"
              >
                {t("Listen later", "بعد میں سنیں گے")}
              </button>
            </div>
          </div>
        )}

        {/* Red help panel for an urgent situation. It stays after the call ends,
            so the call buttons are always one tap away. */}
        {urgent && (
          <div role="alert" className="w-full max-w-xl rounded-3xl bg-rose-600 p-[clamp(0.75rem,4vw,1.25rem)] text-center text-white shadow-2xl">
            <p className="text-[clamp(1.4rem,6.5vw,1.9rem)] leading-[2]">⚠️ {ur ? urgent.rule.titleUr : urgent.rule.title}</p>
            {urgent.rule.tipsUr && (
              <p className="mt-1 text-[clamp(1rem,4.5vw,1.25rem)] leading-[2]">{ur ? urgent.rule.tipsUr : TIPS_EN[urgent.rule.id]}</p>
            )}
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <a
                href={`tel:${helpline.number}`}
                className="flex items-center justify-center gap-3 rounded-full bg-white px-6 py-2 text-[clamp(1.15rem,5.5vw,1.5rem)] leading-[2] text-rose-700 shadow-lg active:scale-95"
              >
                <CallIcon className="size-[0.9em]" />
                {t(`Call ${helpline.number}`, `${helpline.labelUr} پر کال`)}
              </a>
              {childPhone && (
                <a
                  href={`tel:${childPhone}`}
                  className="flex items-center justify-center gap-3 rounded-full bg-rose-900 px-6 py-2 text-[clamp(1.15rem,5.5vw,1.5rem)] leading-[2] text-white shadow-lg active:scale-95"
                >
                  <CallIcon className="size-[0.9em]" />
                  {t(`Call ${childName}`, `${childName} کو کال`)}
                </a>
              )}
            </div>
            <p className="mt-2 text-[clamp(0.95rem,4vw,1.125rem)] leading-[2]">{t(`${childName} is being told.`, `${childName} کو بتایا جا رہا ہے۔`)}</p>
          </div>
        )}

        {/* Small note for worries that the family should hear about today. */}
        {concerns.length > 0 && (
          <p className="w-full max-w-xl rounded-2xl bg-amber-200 px-4 py-1 text-center text-[clamp(0.95rem,4vw,1.125rem)] leading-[2.2] text-amber-900">
            📝 {concerns.map((c) => (ur ? c.rule.titleUr : c.rule.title)).join(ur ? "، " : ", ")}:{" "}
            {t(`${childName} will be told.`, `${childName} کو بتا دیا جائے گا۔`)}
          </p>
        )}

        {/* What Khairiyat just said (hidden while the red panel needs the space). */}
        {lastKhairiyat && inCall && !urgent && (
          // dir="auto" lets the browser pick the direction: Roman Urdu left-to-right, Urdu script right-to-left.
          <p
            dir="auto"
            className="max-h-[26dvh] w-full max-w-xl overflow-y-auto px-1 text-center text-[clamp(1.05rem,4.6vw,1.3rem)] leading-[1.9] break-words"
          >
            {lastKhairiyat.text}
          </p>
        )}
        {status === "done" && (
          <p className="max-w-xl text-center text-[clamp(1.2rem,5.5vw,1.6rem)] leading-[2.2]">
            {t(`Thank you ${parentName}! Take care.`, `شکریہ ${parentName}! اپنا خیال رکھیے گا۔`)}
          </p>
        )}
        {/* Confirms the family was told (or that it failed), after the call. */}
        {summaryState === "sent" && (
          <p className="text-center text-[clamp(0.95rem,4vw,1.1rem)] leading-[2.2] text-emerald-800">
            ✓ {t(`Today's talk is saved for ${childName}.`, `آج کی بات ${childName} کے لیے محفوظ ہو گئی۔`)}
          </p>
        )}
        {summaryState === "failed" && (
          <p className="text-center text-[clamp(0.95rem,4vw,1.1rem)] leading-[2.2] text-rose-700">
            {t("The talk could not be saved. Please check the internet.", "بات محفوظ نہیں ہو سکی۔ انٹرنیٹ چیک کریں۔")}
          </p>
        )}
        {errorText && (
          <p className="max-w-xl text-center text-[clamp(1rem,4.5vw,1.25rem)] leading-[2.2] text-rose-700">{t(...errorText)}</p>
        )}

        {inCall && (
          <button
            onClick={end}
            className="shrink-0 rounded-full bg-rose-600 px-8 py-2 text-[clamp(1.2rem,5.8vw,1.6rem)] leading-[2] text-white shadow-lg active:scale-95"
          >
            {t("End the talk", "بات ختم کریں")}
          </button>
        )}
        {/* The parent's own voice message to the family: separate from talking with Khairiyat. */}
        {(canSendMessage || showAll) && !inCall && status !== "ending" && (
          <ParentMessage
            talkToken={talkToken}
            childName={childName}
            afterCall={status === "done"}
            onBusyChange={setMessageBusy}
            viewOnly={!canSendMessage}
          />
        )}
        {/* One-time phone setup (install the app, allow calls); hidden during a call and once done. */}
        {!inCall && status !== "ending" && <PhoneSetup talkToken={talkToken} vapidPublicKey={vapidPublicKey} showAll={showAll} viewOnly={viewOnly} />}
      </section>

      <footer className="mt-3 w-full max-w-2xl text-center text-[clamp(0.8rem,3.4vw,0.9rem)] leading-[2.2] text-stone-500">
        {t("Khairiyat is an AI companion. In an emergency, call 1122.", "خیریت ایک AI ساتھی ہے۔ ایمرجنسی میں 1122 پر کال کریں۔")}
      </footer>
    </main>
  );
}
