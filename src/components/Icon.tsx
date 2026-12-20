const paths = {
  home: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 17-4.3-4.3",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  ticket: "M3 7a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-4zM14 5v14",
  ball: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 5 3.8 2.8-1.5 4.4H9.7l-1.5-4.4z",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm8.4 4.5-.1-3 2-1.6-2-3.4-2.4.8-2.6-1.5L14.8 2h-4l-.5 2.8-2.6 1.5-2.4-.8-2 3.4 2 1.6v3l-2 1.6 2 3.4 2.4-.8 2.6 1.5.5 2.8h4l.5-2.8 2.6-1.5 2.4-.8 2-3.4z",
  play: "M7 4v16l13-8z",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  external: "M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  menu: "M3 12h18M3 6h18M3 18h18",
  download: "M12 5v14M9 19h6M9 16l3 3 3-3",
  pause: "M6 4h4v16H6zM14 4h4v16h-4z",
  close: "M18 6L6 18M6 6l12 12",
  "chevron-left": "M15 6l-6 6 6 6",
  "chevron-right": "M9 6l6 6-6 6",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2",
  folder: "M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z",
  compass: "M12 3a9 9 0 0 0-9 9 9 9 0 0 0 9 9 9 9 0 0 0 9-9 9 9 0 0 0-9-9zm0 16a7 7 0 0 1-7-7 7 7 0 0 1 7-7 7 7 0 0 1 7 7 7 7 0 0 1-7 7zM12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 22, style }: { name: IconName; size?: number; style?: React.CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={style}
    >
      <path d={paths[name]} fill={name === "play" ? "currentColor" : undefined} />
    </svg>
  );
}
