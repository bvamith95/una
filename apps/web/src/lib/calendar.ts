// "Add to my calendar" export (team feedback 2026-09-26): an iCalendar
// (.ics, RFC 5545) file built entirely in the browser. Imports into
// Google, Apple and Outlook calendars, needs no backend or sending domain,
// and no profile data leaves the device -- and the calendar app does the
// reminding, which the email path (SAA-24) can't yet.

export interface CalendarEvent {
  // Stable across exports so re-importing after a date change updates the
  // existing event instead of duplicating it.
  uid: string;
  date: Date;
  title: string;
  description: string;
  url: string | null;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

// Local calendar date: step dates are computed at local midnight
// (resolveStepDate), and all-day events carry no time zone.
function formatDate(date: Date): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

function formatUtcTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

function escapeText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// RFC 5545 caps content lines at 75 octets (not characters -- em dashes
// and accented names are multi-byte), continuing with a leading space.
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let currentBytes = 0;
  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines spend one octet on the leading space
    if (currentBytes + charBytes > limit) {
      parts.push(current);
      current = "";
      currentBytes = 0;
    }
    current += char;
    currentBytes += charBytes;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function buildIcs(events: CalendarEvent[], now: Date): string {
  const stamp = formatUtcTimestamp(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Una//Checklist//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Una checklist",
  ];
  for (const event of events) {
    const nextDay = new Date(event.date);
    nextDay.setDate(nextDay.getDate() + 1);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${formatDate(event.date)}`,
      `DTEND;VALUE=DATE:${formatDate(nextDay)}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.description)}`
    );
    if (event.url) lines.push(`URL:${event.url}`);
    // A week out (time to book or gather documents) and the day before, at
    // 9 AM: an all-day event starts at midnight, so plain -P7D / -P1D fired
    // at midnight. -P6DT15H = 9 AM seven days before, -PT15H = 9 AM the day
    // before (Apple Calendar shows them as "1 week before" / "1 day before",
    // 9 AM). Google Calendar ignores alerts in imported files and applies
    // the user's own default notifications instead (docs/decisions.md 28).
    for (const trigger of ["-P6DT15H", "-PT15H"]) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeText(event.title)}`,
        `TRIGGER:${trigger}`,
        "END:VALARM"
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

export function downloadIcs(filename: string, contents: string): void {
  const blob = new Blob([contents], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
