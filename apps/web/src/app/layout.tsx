import type { ReactNode } from "react";
import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { signInRequired } from "@/lib/session";
import "./globals.css";

export const metadata = { title: "Helpdesk Lab", robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <Link href="/" className="brand">Helpdesk Lab</Link>
          <nav>
            <Link href="/">Tickets</Link>
            <Link href="/tickets/new">New ticket</Link>
            <Link href="/settings">Settings</Link>
            {signInRequired() ? (
              <form action={logoutAction}><button className="link">Sign out</button></form>
            ) : null}
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
