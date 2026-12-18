/** Line pictograms for movie nights: 24×24, stroke follows the text color. */
type Name = "ticket" | "popcorn" | "guests" | "ballot" | "clapper" | "clock" | "calendar" | "crown";

const PATHS: Record<Name, string> = {
  ticket: "M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 0 0-4V6H3zM15 6v12",
  popcorn:
    "M6 9l1.6 11h8.8L18 9M6 9a2.2 2.2 0 0 1 1.6-3.8A2.6 2.6 0 0 1 12 4a2.6 2.6 0 0 1 4.4 1.2A2.2 2.2 0 0 1 18 9zM10 9l.6 11M14 9l-.6 11",
  guests:
    "M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.8a3.2 3.2 0 0 1 0 6M18 14.2c1.8.9 3 2.9 3 5.8",
  ballot: "M4 13h16v7H4zM8 13V4h8v9M10.5 8.5l1.3 1.3 2.7-2.8",
  clapper: "M4 10h16v10H4zM4 10l2-5.5 14 3.4L19.5 10M8.6 5.4l2 3.6M13.2 6.5l2 3.5",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2",
  calendar: "M4 6h16v14H4zM4 10h16M8.5 3.5V7M15.5 3.5V7",
  crown: "M4 18h16M4.5 15 3 7l5 3.5L12 5l4 5.5L21 7l-1.5 8z",
};

export function NightIcon({ name, size = 18 }: { name: Name; size?: number }) {
  return (
    <svg
      className="night-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
