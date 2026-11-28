import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { cookies } from "next/headers";
import LangProvider from "@/components/i18n/LangProvider";
import TalkScreen from "@/components/TalkScreen";
import { TALK_LANG_COOKIE, readLang } from "@/lib/i18n";
import { vapidPublicKey } from "@/lib/push";
import { getParentByTalkToken } from "@/lib/data";
import { isValidTalkToken } from "@/lib/security";
import { currentUser } from "@/lib/auth";
import Loading from "@/components/ui/Loading";

// Each parent's page links to their own app manifest, so "add to home screen" installs
// an app that opens straight to this screen. noindex: never in search results.
export async function generateMetadata({ params }: PageProps<"/talk/[token]">): Promise<Metadata> {
  const { token } = await params;
  return {
    title: "خیریت",
    robots: { index: false, follow: false },
    manifest: isValidTalkToken(token) ? `/talk/${token}/manifest.webmanifest` : undefined,
    icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { capable: true, title: "خیریت", statusBarStyle: "default" },
  };
}

export const viewport: Viewport = { themeColor: "#047857" };

// Opened directly from a link, QR code or home-screen icon, and looked up on every visit.
export const instant = false;

// The parent's screen: one big button to start the daily conversation.
// The link contains a long random token, so only the family who shared it can open it.
export default function TalkPage({ params, searchParams }: PageProps<"/talk/[token]">) {
  return (
    <Suspense fallback={<Loading full />}>
      <ParentTalkScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

type ScreenProps = Pick<PageProps<"/talk/[token]">, "params" | "searchParams">;

async function ParentTalkScreen({ params, searchParams }: ScreenProps) {
  const { token } = await params;
  const parent = await getParentByTalkToken(token);
  if (!parent) notFound();
  const lang = readLang((await cookies()).get(TALK_LANG_COOKIE)?.value, "ur");
  // "Back" appears only when the family opened this screen from their dashboard. The shared
  // link, the QR code, a call and the installed app show just the talk screen, even on a
  // phone where the family is signed in.
  // The demo screens opened from the start page also get a way back to it.
  const from = (await searchParams).from;
  const viewer = from === "family" ? await currentUser() : null;
  const fromDashboard = viewer?.id === parent.familyId;
  const backHref = fromDashboard ? `/family/${parent.id}` : from === "home" && parent.isDemo ? "/" : null;
  // Privacy: from a real family's dashboard the talk screen is only shown, so nobody talks
  // or records as the family member, answers their call or takes over their calls. The
  // private link and QR code open the fully working screen.
  const viewOnly = fromDashboard && !parent.isDemo;

  return (
    <LangProvider lang={lang}>
    <TalkScreen
      talkToken={parent.talkToken}
      nickname={parent.nickname}
      nicknameUr={parent.nicknameUr}
      childNameUr={parent.childNameUr}
      childPhone={parent.childPhone}
      vapidPublicKey={vapidPublicKey()}
      canSendMessage={!parent.isDemo && !viewOnly}
      showAll={parent.isDemo || viewOnly}
      viewOnly={viewOnly}
      nameEn={parent.nickname}
      childNameEn={parent.childName}
      backHref={backHref}
    />
    </LangProvider>
  );
}
