import type { ReactNode } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { VOICE_COOKIE, voiceOn } from "@helpdesk-lab/shared";
import { logoutAction } from "@/app/actions";
import { publicDemo, signInRequired } from "@/lib/session";
import { NavTabs } from "@/components/nav-tabs";
import { VoiceProvider, VoiceSwitch } from "@/components/voice-mode";
import { TicketIcon } from "@/components/icons";
import "./globals.css";

export const metadata = { title: "Helpdesk Lab", robots: { index: false, follow: false } };
export const viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const voice = voiceOn((await cookies()).get(VOICE_COOKIE)?.value);
  return (
    <html lang="en">
      <body>
        <VoiceProvider initial={voice}>
          <header className="global">
            <div className="global-bar">
              <Link href="/" className="app-mark"><span className="tile tile-ticket"><TicketIcon /></span><span>Helpdesk Lab</span></Link>
              <form action="/" method="get" className="global-search" role="search">
                <label className="sr-only" htmlFor="q">Search tickets</label>
                <input id="q" name="q" type="search" placeholder="Search tickets: subject, lab, contact, serial or number" />
                <input type="hidden" name="view" value="all" />
              </form>
              <div className="global-actions">
                <VoiceSwitch />
                {signInRequired() ? (
                  <form action={logoutAction}><button className="link">Sign out</button></form>
                ) : null}
              </div>
            </div>
            <nav className="app-nav" aria-label="App">
              <span className="app-name">Service</span>
              <NavTabs />
            </nav>
          </header>
          {publicDemo() ? (
            <p className="demo-note" role="note">
              <b>Public demo.</b> Everything here is invented, and anyone can change tickets. The data is reset every night;
              settings are read-only. The assistant is a live AI model with an hourly limit per visitor. Voice works in Chrome and Edge.
            </p>
          ) : null}
          <main>{children}</main>
        </VoiceProvider>
      </body>
    </html>
  );
}
