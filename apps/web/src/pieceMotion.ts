import { useLayoutEffect, useRef, type RefObject } from "react";
import { playSound } from "./sound";

export type PiecePosition = { kind: string; x: number; y: number };

/**
 * Pairs the pieces that left a spot with the ones that appeared elsewhere, closest first.
 * Units have no identity of their own, so any piece of the same player and type will do.
 */
export function matchPieceMoves(before: PiecePosition[], after: PiecePosition[]) {
  const gone = [...before];
  const came = after.filter((piece) => {
    const stayed = gone.findIndex((old) => old.kind === piece.kind && old.x === piece.x && old.y === piece.y);
    if (stayed < 0) return true;
    gone.splice(stayed, 1);
    return false;
  });
  const pairs = came
    .flatMap((to) => gone.filter((from) => from.kind === to.kind).map((from) => ({ from, to })))
    .sort((a, b) => Math.hypot(a.to.x - a.from.x, a.to.y - a.from.y) - Math.hypot(b.to.x - b.from.x, b.to.y - b.from.y));
  const moved: { from: PiecePosition; to: PiecePosition }[] = [];
  for (const pair of pairs) {
    if (!came.includes(pair.to) || !gone.includes(pair.from)) continue;
    came.splice(came.indexOf(pair.to), 1);
    gone.splice(gone.indexOf(pair.from), 1);
    moved.push(pair);
  }
  return { moved, added: came, removed: gone };
}

type Drawn = PiecePosition & { element: SVGGElement };

/**
 * Slides, drops and lifts off the unit tokens when the game's units change. A march the
 * player has drafted is already drawn where it was set down, so it does not move twice.
 */
export function usePieceMotion(board: RefObject<HTMLElement | null>, units: unknown) {
  const previous = useRef<{ units: unknown; pieces: Drawn[] } | null>(null);

  useLayoutEffect(() => {
    const layer = board.current?.querySelector<SVGGElement>(".map-pieces");
    if (!layer) return;
    const pieces: Drawn[] = [...layer.querySelectorAll<SVGGElement>("[data-piece]")].map((element) => ({
      element,
      kind: element.dataset.piece!,
      x: Number(element.dataset.x),
      y: Number(element.dataset.y)
    }));
    const last = previous.current;
    previous.current = { units, pieces };
    // Every broadcast brings a new object, so compare the contents.
    if (!last || JSON.stringify(last.units) === JSON.stringify(units)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const { moved, added, removed } = matchPieceMoves(last.pieces, pieces);
    for (const { from, to } of moved as { from: Drawn; to: Drawn }[]) {
      const slide = to.element.animate(
        [
          { translate: `${from.x - to.x}px ${from.y - to.y}px` },
          { translate: `${(from.x - to.x) / 2}px ${(from.y - to.y) / 2 - 26}px`, offset: 0.5 },
          { translate: "0px 0px" }
        ],
        { duration: 520, easing: "ease-in-out" }
      );
      slide.onfinish = () => playSound("drop");
    }
    for (const { element } of added as Drawn[]) {
      element.animate([{ translate: "0px -30px", opacity: 0 }, { translate: "0px 0px", opacity: 1 }], { duration: 320, easing: "ease-out" });
    }
    for (const { element } of removed as Drawn[]) {
      // React has already dropped or reused the original, so a copy takes the fall.
      const ghost = element.cloneNode(true) as SVGGElement;
      ghost.removeAttribute("data-piece");
      ghost.removeAttribute("data-liftable");
      ghost.style.pointerEvents = "none";
      layer.appendChild(ghost);
      ghost.animate([{ translate: "0px 0px", opacity: 1 }, { translate: "0px -34px", opacity: 0 }], { duration: 600, easing: "ease-in", fill: "forwards" })
        .onfinish = () => ghost.remove();
    }
  });
}
