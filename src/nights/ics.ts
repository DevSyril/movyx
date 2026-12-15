import type { Candidate, Night } from "./types";

const escape = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** RFC 5545 §3.1: fold lines longer than 75 octets. */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (size + n > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function toIcs(n: Night, candidates: Candidate[], durationMinutes = 180): string {
  const start = new Date(n.startsAt);
  const end = new Date(start.getTime() + durationMinutes * 60_000);
  const chosen = candidates.find((c) => c.ref === n.chosenItem);
  const description = chosen
    ? `Film choisi : ${chosen.title}`
    : candidates.length
      ? `Films proposés : ${candidates.map((c) => c.title).join(", ")}`
      : "";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Movyx//Soirees cine//FR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:movyx-night-${n.id}@movyx`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(start)}`,
    `DTEND:${utc(end)}`,
    `SUMMARY:${escape(n.title)}`,
    ...(description || n.notes
      ? [`DESCRIPTION:${escape([description, n.notes].filter(Boolean).join("\n"))}`]
      : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escape(n.title)}`,
    "TRIGGER:-PT1H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
