# خیریت · Khairiyat

**An AI voice companion that calls the people you love, talks with them in Urdu, and keeps their family informed.**

Built for the Capital Youth Expo (CYE) 2026 Innovation Sprint Hackathon · Track: **Urdu & Regional Tech**

**Live app:** https://khairiyat.vercel.app (click **Open the demo**, no sign-up needed)

## Team ByteBloom

| Name | Role |
|---|---|
| Ayesha Shabeer | Team Lead |
| Khadija Barki | Team Member |

## Team Collaboration

We developed the idea together and tested Khairiyat together. The build work was divided by phase.

| Member | Contribution |
|---|---|
| **Khadija Barki** (Team Member) | Project setup, Urdu voice talk screen, safety alerts and family dashboard; **Phase 1 to Phase 3**: family accounts, demo account with sample data, call system, family alerts, security hardening, first automated tests; GitHub, Vercel and scheduler setup |
| **Ayesha Shabeer** (Team Lead) | **Phase 4 and Phase 5**: voice messages, monthly doctor report, call timing and scheduled calls, redesign, Urdu and English, final improvements, testing and security review, README and submission |
| **Together** | Idea development, testing, and building with the help of an AI coding assistant (Claude Code) |

## Development phases

| Phase | Focus | What was built | Lead |
|---|---|---|---|
| Foundation | Core idea | Urdu voice talk screen, safety detection, family dashboard, summaries and memory | Khadija Barki |
| 1 | Family accounts | Sign up and sign in, add a family member, private link with QR code, each family sees only its own data, demo button | Khadija Barki |
| 2 | Calls | Installable web app, incoming call screen, daily call, **Call now**, calling again when unanswered | Khadija Barki |
| 3 | Family alerts | Notifications on the family's devices for emergencies, summaries and unanswered calls | Khadija Barki |
| 4 | Voice and report | Voice messages in both directions, monthly report for the doctor | Ayesha Shabeer |
| 5 | Improvements and finish | See the list below | Ayesha Shabeer |

**Phase 5 in detail**

- **Calls:** 2 or 5 minute ringing for each family member, second call after 15 minutes, a call at every set time and medicine time, repeating call notification, live call status on the dashboard
- **Family and design:** any relative can be added, optional photos, warm mobile-first redesign, dark mode, new doctor report layout, loading screen and clearer navigation
- **Conversation:** Urdu or English, correct Pakistan time, gentle daily health questions that stop during an emergency
- **Finish:** testing, security review, README

## The problem

Many older people in Pakistan live alone or far from their families, who work in other cities or abroad. Their families worry: did Ammi take her medicine, is Abbu feeling well, would anyone know if something went wrong? Most apps expect an older person to type, read English and remember to open them.

Khairiyat asks them only to **answer a call, press one big button and talk**, in the language they speak at home.

> Khairiyat doesn't replace family. It brings families closer.

## Try it in 3 minutes

1. Open https://khairiyat.vercel.app and click **Open the demo**. No sign-up is needed. You'll see two demo family members with a week of sample data (labelled *Sample*).
2. Open **Ammi**, then **Open Ammi's talk screen** (or go to https://khairiyat.vercel.app/talk/demo-ammi).
3. Press **بات کریں**, allow the microphone (headphones help), and talk in Urdu. For example:
   - *"Raat ko neend nahi aayi, ghutne mein dard tha"*
   - *"Kisi ne phone kar ke OTP maanga tha"* (fraud warning)
   - *"Seene mein dard ho raha hai"* (emergency: help buttons appear and the dashboard shows an alert)
4. Press **بات ختم کریں**, then return to Ammi's dashboard. The new check-in appears within about 10 seconds.

The demo's talk screen also shows the voice message button; recording is switched off there because the demo is shared by everyone.

To try the whole flow, create a family account, add a family member, open their QR link on a phone, add the app to the home screen, allow calls, and click **Call now** on the dashboard.

## What it does

**For the person being cared for**
- Real-time **voice conversation in Pakistani Urdu**; understands Punjabi (replies in Urdu by default); English can be chosen for each family member
- For parents and grandparents it can speak like a **daughter or a son**, with the right Urdu grammar for a woman or a man
- **Remembers previous days** ("Yesterday you mentioned knee pain, how is it today?")
- Asks gently about mood, pain, sleep, food and medicines; never diagnoses or suggests new medicines
- Tells the current **Pakistan time** when asked
- Large Nastaliq Urdu screen with one button; installable as an app

**Calls**
- **Daily call** at a chosen time, plus a call at **each medicine time**
- Each call rings for **5 or 2 minutes** (chosen for each family member), with a notification that repeats while it rings
- After no answer or **Later**, Khairiyat **calls again 15 minutes** after the first call. If the second call is not answered either, the family is told. An answered call causes no second call and no alert
- **Call now** button on the dashboard, which waits while a call is ringing or in progress and shows what is happening

**Safety**
- Watches for **22 situations** in two levels: 12 urgent (chest pain, stroke signs, a fall, breathing trouble, gas leak, intruder and more) and 10 concerns (fever, missed medicine, loneliness, fraud calls and more)
- Two layers of detection: the AI raises an alert itself (tool calling), and a keyword check in Roman Urdu and Urdu script backs it up
- Urgent situations show **one-tap buttons** for Rescue 1122 (police 15 for an intruder) and for calling the family, plus safety advice in Urdu
- In an emergency the AI drops the daily health questions
- The AI never calls emergency services by itself: a person decides

**For the family**
- Sign up, add any relative (medicines, interests, call times, voice, optional photo), and share a private link by QR code
- After each conversation: a short summary, scores (mood, sleep, pain, medicine, food) and a message preview
- **Notifications on the family's phone or computer** (optional, one tap to turn on): emergencies during the call, the summary after it, and unanswered calls. They go at the same time to every device signed in to the family account that turned them on (up to 10)
- Live alerts during the call, 7-day charts and history; the dashboard refreshes by itself
- **Voice messages**: a family member records up to a minute; it is played at the start of the next conversation ("Ali ka paigham aaya hai"), and the dashboard shows when it was heard
- **Private preview**: opened from the family's dashboard, the talk screen can only be looked at (talk, voice message, calls and phone setup do nothing), so nobody acts in that person's name; the private link or QR code opens the working screen. The shared demo can still be talked to
- **Voice replies**: a separate button on the talk screen records up to a minute and sends it straight to the family, who play it on the dashboard (never sent to the AI)
- **Monthly report for the doctor**: averages, medicine days, warnings and a day-by-day table; print it or save it as PDF
- **English / Urdu switch** on the family pages and the talk screen (AI summaries, notifications and the spoken conversation are not switched by it)
- Warm, mobile-first design with dark mode, a settings page and bottom navigation on phones
- If the AI summary is unavailable, the check-in and its alerts are still saved and marked as needing attention

## How it works

```mermaid
flowchart LR
  P[Family member's phone<br/>talk screen] -- "one-time token request" --> S[Next.js server<br/>on Vercel]
  P <-- "live audio" --> L[Gemini Live API]
  S -- "creates locked token" --> L
  S -- "summary after the call" --> G[Gemini API]
  S <--> D[(Supabase<br/>Postgres + Auth)]
  F[Family dashboard] <--> S
  T[cron-job.org / GitHub Actions<br/>timer] -- "secret request" --> S
  S -- "Web Push call" --> P
  S -- "Web Push alerts" --> F
```

1. The browser asks our server for a **single-use token**. The server locks the model, voice and instructions (including memory and medicines) into it, so the API key never reaches the browser.
2. Audio streams between the phone and Gemini Live. The AI calls a `raise_alert` tool when it hears something worrying.
3. After the call, the server asks Gemini for a summary in a fixed JSON shape, checks every field again, and saves **only the summary and scores**. If the AI is busy, a basic check-in is saved and the summary is retried.
4. A timer calls the scheduler every minute. It rings family members whose call time has arrived, using Web Push (browser notifications), and handles unanswered calls.

## AI models

| Task | Model |
|---|---|
| Live voice conversation | `gemini-3.8-live` |
| Female voice / male voice | `Sulafat` / `Achird` |
| Summaries and scores | `gemini-3.5-flash-lite`, falling back to `gemini-3.5-flash`, then `gemini-3.8-flash` |

Models and voices can be changed with environment variables.

## Privacy and security

- **Khairiyat never stores conversation audio or transcripts.** The text is held in memory only to make the summary.
- A family voice message is saved: one per family member, readable only by that family's upload and that person's talk link, and **erased once it has been played to the end**. It is not sent to the AI.
- A voice reply to the family is also saved: the newest 5 per family member, playable only by the signed-in family, which can delete them. It is not sent to the AI.
- Conversations are processed by **Google's Gemini API**. On the free tier, Google may use that content to improve its products, so please test with made-up conversations. A production service needs a paid tier with suitable data terms.
- Consent is required when a family member is added, and the AI says it is an AI if asked.
- Database tables have Row Level Security on and give browser roles no access; only the server reads them, and every family page and action checks ownership.
- Family sign-in uses Supabase Auth with `httpOnly` cookies. Each talk link holds a random 32-character token that the family can replace.
- API routes check the request origin, validate input and limit body size; push messages are only sent to known browser push services; rate limits are kept in memory (best effort on serverless hosting).
- Security headers block framing and restrict microphone use to this site. Error logs record the error type, never messages that could contain secrets.

## Testing and security review

Checked on 28 November 2026:

| Check | Result |
|---|---|
| Unit tests | 147 of 147 pass |
| Lint and production build | pass |
| Dependency audit (`npm audit --omit=dev`) | 0 known vulnerabilities |
| Secrets in git history or browser code | none found |
| API requests from another website | blocked (403) |
| Scheduler without its secret | blocked (401) |
| Family pages when signed out | no family data shown |
| Database Row Level Security | on for 9 of 9 tables |

## Current limits (prototype)

- Calls ring the **installed web app over the internet**; this is not a phone-line calling service. With the app closed, the phone shows a notification whose sound and vibration repeat while the call rings; it is not a full-screen phone call, and some phones (battery savers) or Chrome's spam protection may delay, silence or hide it.
- Timer accuracy depends on the scheduling service: about a minute with a one-minute timer, longer if only the 5-minute GitHub Actions backup runs.
- Set two call times at least 20 minutes apart, so a second call can finish before the next one.
- Family alerts are **web notifications** (and appear on the dashboard). No WhatsApp or SMS is sent. They can be delayed or hidden by the phone or browser, and on iPhone web notifications need extra setup that this prototype doesn't provide. The shared demo account never sends them. An optional Telegram message exists in the code (one chat for the whole server, not enabled in the live app).
- Gemini's spoken Punjabi sounds unnatural, so replies default to Urdu.
- A voice message plays only when a conversation is started or answered. Recording formats differ between browsers, so a message may not play on some older phones.
- The doctor report is built from AI-made summaries and self-reported answers; it is not a medical record.
- The AI is not a medical device and can mishear or miss things. It must not be relied on for emergencies.
- Sign-up does not confirm email addresses.

## Future ideas (not built yet)

- Calls to an ordinary phone line, so no smartphone or internet is needed
- An Android app with a full-screen call
- WhatsApp summaries
- Natural Pakistani Punjabi, Sindhi, Pashto and Saraiki voices

## APIs, services and libraries used

### External APIs and services
| Service | Used for |
|---|---|
| Google Gemini Live API (`gemini-3.8-live`) | Real-time voice conversation and alert tool calls |
| Google Gemini API (`gemini-3.5-flash-lite`, with the fallbacks above) | Summaries and scores |
| Supabase (Postgres, Auth) | Database and family accounts |
| Web Push with VAPID, delivered by browser push services (for example Google FCM) | Ringing the call and alerting the family |
| cron-job.org | Runs the call scheduler every minute |
| GitHub Actions | Backup scheduler |
| Telegram Bot API | Optional family message (disabled in the live app) |
| Vercel | Hosting |
| Google Fonts (Noto Nastaliq Urdu, Geist, Fraunces) | Fonts, loaded through `next/font` and when generating icons |

Browser features used: Web Audio and AudioWorklet, microphone capture, MediaRecorder, printing to PDF, Service Worker, Push, Notifications, Vibration, BroadcastChannel, Web App Manifest.

### Libraries
| Package | Licence | Used for |
|---|---|---|
| next 16, react 19, react-dom 19 | MIT | Web app and server |
| @google/genai | Apache-2.0 | Gemini APIs |
| @supabase/supabase-js, @supabase/ssr | MIT | Database and sign-in |
| web-push | MPL-2.0 | Sending push messages |
| qrcode | MIT | QR codes for talk links |
| server-only | MIT | Keeps server code out of the browser |
| tailwindcss, @tailwindcss/turbopack | MIT | Styling |
| typescript | Apache-2.0 | Type checking |
| eslint, eslint-config-next | MIT | Code checks |
| tsx | MIT | Running tests |
| @types/node, @types/react, @types/react-dom, @types/qrcode, @types/web-push | MIT | Type definitions |

The project started from the `create-next-app` template. The charts are hand-written SVG.

### AI coding assistance
Developed with help from an AI coding assistant (Claude Code), which the competition rules permit.

## Run it locally

Needs Node.js 20.9 or newer, a free Gemini API key and a free Supabase project.

```bash
npm install
cp .env.example .env.local      # then fill in your values
npx web-push generate-vapid-keys # put the two keys in .env.local
```

1. In Supabase, open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
2. In **Authentication → Sign In / Providers → Email**, turn **Confirm email** off (prototype only).
3. Set a long random `DEMO_PASSWORD` and `CRON_SECRET` in `.env.local`.

```bash
npm run setup:demo   # demo account, demo family members and sample data
npm run dev          # http://localhost:3000
```

**Scheduled calls:** have a scheduler send a request to `/api/cron/tick` every minute with the header `Authorization: Bearer <CRON_SECRET>`.

## Tests

| Command | What it checks |
|---|---|
| `npm test` | 147 offline unit tests: safety rules, voice messages, the doctor report, script conversion, security helpers, push addresses, summary validation, saving calls when the AI fails, scheduling, AI instructions |
| `npm run test:e2e` | Browser checks of the family flow in a real Chrome browser, including another family being blocked (needs a running app; set `BASE_URL` to test a deployment) |
| `npm run test:ai` | 6 checks of a live Gemini conversation through the app (uses a little API quota) |

Also: `npm run lint` and `npm run build`.

## Project layout

```
src/app/            pages and API routes (talk screen, family dashboard, sign-in)
src/components/     UI for the talk screen and the dashboard
src/lib/            AI instructions, safety rules, saving check-ins, calls, security
public/             service worker, microphone processor, app icons
supabase/           database schema
scripts/            demo data and icon generator
tests/              unit, browser and AI tests
```
