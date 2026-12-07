"use client";

import { useEffect, useState } from "react";

const FULL: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };

/** Formats a time in the viewer's own time zone. The server render shows the UTC date until the browser takes over. */
export function LocalTime({ iso, mode = "full" }: { iso: string; mode?: "full" | "ago" }) {
  const [text, setText] = useState(() => iso.slice(0, 10));
  useEffect(() => {
    const t = Date.parse(iso);
    if (Number.isNaN(t)) return;
    if (mode === "full") {
      setText(new Intl.DateTimeFormat(undefined, FULL).format(t));
      return;
    }
    const mins = Math.max(0, Math.round((Date.now() - t) / 60000));
    setText(mins < 60 ? `${mins}m` : mins < 48 * 60 ? `${Math.round(mins / 60)}h` : `${Math.round(mins / 1440)}d`);
  }, [iso, mode]);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
