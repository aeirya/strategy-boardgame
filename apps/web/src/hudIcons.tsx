// Original line icons for the heads-up display, rail and seal.
const paths = {
  round: "M7 3h10M7 21h10M8 3c0 5 8 7 8 9s-8 4-8 9M16 3c0 5-8 7-8 9s8 4 8 9",
  plan: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8v8M8 12h8",
  eye: "M2 12q10-11 20 0q-10 11-20 0M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6",
  crown: "M4 18h16M4 18L3 7l5 4l4-6l4 6l5-4l-1 11",
  battle: "M4 4l12 12M20 4L8 16M13 19l6-6M5 13l6 6",
  coin: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 7l4 5l-4 5l-4-5z",
  menu: "M4 6h16M4 12h16M4 18h16",
  book: "M12 6q-4-3-9-1v14q5-2 9 1q4-3 9-1V5q-5-2-9 1zM12 6v14",
  wand: "M4 20L15 9M14 4v3M19 9h-3M19 4l-2 2M10 6l1 2",
  undo: "M9 5L4 10l5 5M4 10h10a6 6 0 0 1 0 12h-3",
  redo: "M15 5l5 5l-5 5M20 10H10a6 6 0 0 0 0 12h3",
  clear: "M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14",
  play: "M4 5l8 7l-8 7zM13 5l8 7l-8 7z",
  sound: "M4 9h4l5-5v16l-5-5H4zM16 9q3 3 0 6M19 6q5 6 0 12",
  mute: "M4 9h4l5-5v16l-5-5H4zM16 9l6 6M22 9l-6 6",
  cancel: "M6 6l12 12M18 6L6 18",
  check: "M4 13l5 5L20 6",
  march: "M3 12h17M13 5l7 7l-7 7",
  skip: "M5 5l9 7l-9 7zM18 5v14",
  question: "M8 8a4 4 0 1 1 6 4q-2 1-2 4M12 20v0.5"
} as const;

export type HudIconName = keyof typeof paths;

export function HudIcon({ name }: { name: HudIconName }) {
  return (
    <svg className="hud-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}
