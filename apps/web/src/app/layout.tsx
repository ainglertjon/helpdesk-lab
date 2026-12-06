import type { ReactNode } from "react";
import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { signInRequired } from "@/lib/session";
import { NavTabs } from "@/components/nav-tabs";
import { TicketIcon } from "@/components/icons";
import "./globals.css";

export const metadata = { title: "Helpdesk Lab", robots: { index: false, follow: false } };
export const viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="global">
          <div className="global-bar">
            <Link href="/" className="app-mark"><span className="tile tile-ticket"><TicketIcon /></span><span>Helpdesk Lab</span></Link>
            <form action="/" method="get" className="global-search" role="search">
              <label className="sr-only" htmlFor="q">Search tickets</label>
              <input id="q" name="q" type="search" placeholder="Search tickets: subject, lab, contact, serial or number" />
              <input type="hidden" name="view" value="all" />
            </form>
            <div className="global-actions">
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
        <main>{children}</main>
      </body>
    </html>
  );
}
