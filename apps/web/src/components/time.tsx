"use client";
// Dates render in the viewer's own time zone. The server (Railway) runs in UTC, so the
// server-rendered text can differ; suppressHydrationWarning lets the browser's version win.

const FULL: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" };

export function Time({ iso }: { iso: string }) {
  const d = new Date(iso);
  return (
    <time dateTime={iso} title={d.toString()} suppressHydrationWarning>
      {d.toLocaleString(undefined, FULL)}
    </time>
  );
}
