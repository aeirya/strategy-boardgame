import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import type { OrderKind } from "@tabletop/rules";
import { tileCenter } from "./placement";
import { playSound } from "./sound";
import type { MapPoint } from "./visualMap";

/** The order a drop would amount to, drawn as a small icon; `detail` is for battle strengths. */
export type CarryHint = { kind: OrderKind; special?: boolean; detail?: string; missing?: boolean };

export type Carry = {
  face: ReactNode;
  color?: string;
  /** Territories this token may be set down on. */
  legal: string[];
  onLift?: () => void;
  /** What setting it down on this territory would do, shown beside its name. */
  note?: (areaId: string) => CarryHint | undefined;
  /** areaId is set for a legal territory; otherwise the token went back to the tray or off the board. */
  onDrop: (areaId: string, where: "area" | "tray" | "off", tile?: MapPoint) => void;
};

export type Lift = (event: ReactPointerEvent, carry: Carry) => void;

type Held = { face: ReactNode; color?: string; legal: string[]; overArea: string; overTile: string; note?: CarryHint };

const liftDistance = 6;
// Small screens make territories tiny, so a near miss still lands.
const snapDistance = 26;

function areaAt(x: number, y: number) {
  return document.elementFromPoint(x, y)?.closest<HTMLElement | SVGElement>("[data-area]")?.dataset.area ?? "";
}

/** The hex of a territory under a point, even when a piece is standing on it. */
function tileAt(x: number, y: number, areaId: string) {
  const tile = document.elementsFromPoint(x, y).find((element) => element.matches("polygon") && element.closest<SVGElement>("[data-area]")?.dataset.area === areaId);
  return tile?.getAttribute("points") ?? "";
}

function legalAreaNear(x: number, y: number, legal: string[]) {
  const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];
  for (const [dx, dy] of offsets) {
    const area = areaAt(x + dx * snapDistance, y + dy * snapDistance);
    if (legal.includes(area)) return area;
  }
  return "";
}

/**
 * Picking tokens up with pointer events, so mouse, pen and touch behave alike
 * on both HTML buttons and SVG pieces. A press that does not travel stays a click.
 */
export function useCarry() {
  const [held, setHeld] = useState<Held | null>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const stop = useRef<() => void>(() => {});

  useEffect(() => () => stop.current(), []);

  const lift: Lift = (event, carry) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    stop.current();
    const start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    // A finger would hide the token, so it floats above the touch point.
    const raise = event.pointerType === "touch" ? 36 : 0;
    let lifted = false;

    const move = (next: PointerEvent) => {
      if (next.pointerId !== start.id) return;
      if (!lifted) {
        if (Math.hypot(next.clientX - start.x, next.clientY - start.y) < liftDistance) return;
        lifted = true;
        carry.onLift?.();
        playSound("lift");
      }
      const [x, y] = [next.clientX, next.clientY - raise];
      if (ghostRef.current) ghostRef.current.style.transform = `translate(${x}px, ${y}px)`;
      const overArea = legalAreaNear(x, y, carry.legal);
      // Only the hovered tile is state: the token itself moves without re-rendering the board.
      const overTile = overArea ? tileAt(x, y, overArea) : "";
      setHeld((current) => current?.overArea === overArea && current.overTile === overTile ? current : { face: carry.face, color: carry.color, legal: carry.legal, overArea, overTile, note: overArea ? carry.note?.(overArea) : undefined });
    };
    const finish = (next: PointerEvent) => {
      if (next.pointerId !== start.id) return;
      cleanup();
      if (!lifted) return;
      swallowNextClick();
      if (next.type !== "pointerup") return;
      const [x, y] = [next.clientX, next.clientY - raise];
      const area = legalAreaNear(x, y, carry.legal);
      if (area) {
        playSound("drop");
        const points = tileAt(x, y, area);
        carry.onDrop(area, "area", points ? tileCenter(points) : undefined);
        return;
      }
      const tray = document.elementFromPoint(x, y)?.closest("[data-tray]");
      playSound(tray ? "drop" : "refuse");
      carry.onDrop("", tray ? "tray" : "off");
    };
    const cancel = (key: KeyboardEvent) => {
      if (key.key !== "Escape") return;
      key.stopPropagation();
      cleanup();
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("keydown", cancel, true);
      setHeld(null);
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("keydown", cancel, true);
    stop.current = cleanup;
  };

  const ghost = (
    <div ref={ghostRef} className={`carried-token ${held ? "" : "idle"}`} style={{ color: held?.color }} aria-hidden="true">
      <svg viewBox="-32 -32 64 64">{held?.face}</svg>
    </div>
  );

  return { lift, ghost, overArea: held?.overArea ?? "", overTile: held?.overTile ?? "", note: held?.note, legal: held?.legal };
}

/** The browser fires a click after a drag; the drop has already been handled. */
function swallowNextClick() {
  const swallow = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
  };
  window.addEventListener("click", swallow, { capture: true, once: true });
  window.setTimeout(() => window.removeEventListener("click", swallow, true), 0);
}
