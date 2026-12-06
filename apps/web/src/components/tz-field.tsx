"use client";
// datetime-local inputs carry no time zone and the server runs in UTC. This hidden field sends the
// browser's UTC offset (e.g. "-07:00") so the server reads the typed time as the user's local time.
import { useEffect, useState } from "react";

function offset(): string {
  const m = -new Date().getTimezoneOffset();
  const sign = m >= 0 ? "+" : "-";
  const abs = Math.abs(m);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
}

export function TzField() {
  const [tz, setTz] = useState("");
  useEffect(() => setTz(offset()), []);
  return <input type="hidden" name="tz" value={tz} />;
}
