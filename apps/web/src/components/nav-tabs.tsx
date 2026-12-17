"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/", label: "Tickets", match: (p: string) => p === "/" || p.startsWith("/tickets") },
  { href: "/calls", label: "Calls", match: (p: string) => p.startsWith("/calls") },
  { href: "/work-orders", label: "Work Orders", match: (p: string) => p.startsWith("/work-orders") },
  { href: "/dispatch", label: "Dispatch", match: (p: string) => p.startsWith("/dispatch") || p.startsWith("/technicians") },
  { href: "/accounts", label: "Accounts", match: (p: string) => p.startsWith("/accounts") },
  { href: "/contacts", label: "Contacts", match: (p: string) => p.startsWith("/contacts") },
  { href: "/assets", label: "Instruments", match: (p: string) => p.startsWith("/assets") },
  { href: "/reports", label: "Reports", match: (p: string) => p.startsWith("/reports") },
  { href: "/knowledge", label: "Knowledge", match: (p: string) => p.startsWith("/knowledge") },
  { href: "/references", label: "References", match: (p: string) => p.startsWith("/references") },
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
