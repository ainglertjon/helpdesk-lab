"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Tickets", match: (p: string) => p === "/" || (p.startsWith("/tickets/") && p !== "/tickets/new") },
  { href: "/tickets/new", label: "New Ticket", match: (p: string) => p === "/tickets/new" },
  { href: "/settings", label: "Settings", match: (p: string) => p.startsWith("/settings") },
];

export function NavTabs() {
  const path = usePathname();
  return (
    <>
      {TABS.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.match(path) ? "page" : undefined}>{t.label}</Link>
      ))}
    </>
  );
}
