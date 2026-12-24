/** Looks the player can switch between, kept in this browser. */
export const boardStyleOptions = {
  tileLines: { label: "Tile lines", choices: { full: "Full", faint: "Faint", none: "Hidden" } },
  highlight: { label: "Highlight", choices: { fill: "Lit tiles", outline: "Outline only" } },
  castles: { label: "Castles", choices: { castle: "Battlements", roofs: "Roofs", shapes: "Shapes" } },
  units: { label: "Unit icons", choices: { figures: "Figures", shapes: "Shapes" } },
  pieces: { label: "Pieces", choices: { hex: "Fill the tile", disc: "Round" } }
} as const;

export type BoardStyle = { [K in keyof typeof boardStyleOptions]: keyof (typeof boardStyleOptions)[K]["choices"] };

export const defaultBoardStyle: BoardStyle = { tileLines: "faint", highlight: "fill", castles: "castle", units: "figures", pieces: "hex" };

const storageKey = "tabletop-board-style";

export function loadBoardStyle(): BoardStyle {
  try {
    const saved = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}") as Record<string, string>;
    return Object.fromEntries(Object.entries(defaultBoardStyle).map(([key, fallback]) => {
      const choices = boardStyleOptions[key as keyof BoardStyle].choices;
      return [key, saved[key] in choices ? saved[key] : fallback];
    })) as BoardStyle;
  } catch {
    return defaultBoardStyle;
  }
}

export function saveBoardStyle(style: BoardStyle) {
  window.localStorage.setItem(storageKey, JSON.stringify(style));
}
