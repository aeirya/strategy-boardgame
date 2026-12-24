import type { OrderKind, UnitType } from "@tabletop/rules";
import type { CSSProperties } from "react";
import { loadBoardStyle } from "./boardStyle";
import type { MapPoint } from "./visualMap";
import { boardIconKinds, orderKinds, unitTypes, type BoardIconKind } from "./labels";

export const unitIconStorageKey = "tabletop-unit-icon-designs";

export const orderIconStorageKey = "tabletop-order-icon-designs";

export const boardIconStorageKey = "tabletop-board-icon-designs";

export type IconDesign = {
  points: MapPoint[];
  closed: boolean;
  shapes?: IconShape[];
};

export type IconShape = {
  points: MapPoint[];
  closed: boolean;
  fill?: string;
  stroke?: string;
  strokeWidth?: string;
  strokeLinecap?: CSSProperties["strokeLinecap"];
  strokeLinejoin?: CSSProperties["strokeLinejoin"];
};

export type IconDesignLibrary = {
  units: Record<UnitType, IconDesign>;
  orders: Record<OrderKind, IconDesign>;
  board: Record<BoardIconKind, IconDesign>;
};

export const defaultUnitIconDesigns: Record<UnitType, IconDesign> = {
  infantry: { closed: true, points: [[-9, -12], [9, -12], [11, 12], [-11, 12]] },
  cavalry: { closed: true, points: [[0, -14], [13, 0], [0, 14], [-13, 0]] },
  fleet: { closed: true, points: [[-15, 8], [0, -11], [15, 8]] },
  artillery: { closed: true, points: [[-12, -10], [12, -10], [12, -4], [4, -4], [4, 12], [-4, 12], [-4, -4], [-12, -4]] }
};

export const defaultOrderIconDesigns: Record<OrderKind, IconDesign> = {
  advance: { closed: true, points: [[-14, -4], [3, -4], [3, -11], [14, 0], [3, 11], [3, 4], [-14, 4]] },
  defend: { closed: true, points: [[-11, -11], [11, -11], [11, 11], [-11, 11]] },
  support: { closed: true, points: [[-4, -13], [4, -13], [4, -4], [13, -4], [13, 4], [4, 4], [4, 13], [-4, 13], [-4, 4], [-13, 4], [-13, -4], [-4, -4]] },
  disrupt: { closed: true, points: [[-12, -9], [-5, -9], [0, -2], [5, -12], [12, -12], [4, 2], [11, 2], [0, 13], [-11, 2], [-4, 2]] },
  gather: { closed: true, points: [[-10, -8], [0, -13], [10, -8], [12, 5], [0, 13], [-12, 5]] }
};

export const defaultBoardIconDesigns: Record<BoardIconKind, IconDesign> = {
  majorObjective: { closed: true, points: [[0, -14], [13, -5], [10, 12], [-10, 12], [-13, -5]] },
  objective: { closed: true, points: [[-10, -10], [10, -10], [10, 10], [-10, 10]] },
  resourceSite: { closed: true, points: [[0, -13], [13, 0], [0, 13], [-13, 0]] },
  capacity: { closed: true, points: [[-12, 9], [-8, -9], [8, -9], [12, 9]] },
  initiative: { closed: true, points: [[0, -14], [12, 10], [0, 5], [-12, 10]] },
  combat: { closed: false, points: [[-12, -12], [12, 12], [0, 0], [12, -12], [-12, 12]] },
  orders: { closed: false, points: [[-12, -8], [12, -8], [-12, 0], [12, 0], [-12, 8], [12, 8]] },
  facedown: { closed: true, points: [[-12, -9], [12, -9], [12, 9], [-12, 9]] },
  special: { closed: true, points: [[0, -14], [4, -4], [14, 0], [4, 4], [0, 14], [-4, 4], [-14, 0], [-4, -4]] }
};

const shape = (points: MapPoint[], closed = true): IconShape => ({ points, closed });
const design = (...shapes: IconShape[]): IconDesign => ({ points: shapes[0].points, closed: shapes[0].closed, shapes });

/** Level two is always the level one silhouette with more on top of it. */
export const castleIconSets: Record<"castle" | "roofs", Record<"objective" | "majorObjective", IconDesign>> = {
  castle: {
    objective: design(shape([[-9, 11], [-9, -7], [-5, -7], [-5, -3], [-2, -3], [-2, -7], [2, -7], [2, -3], [5, -3], [5, -7], [9, -7], [9, 11]])),
    majorObjective: design(shape([[-14, 12], [-14, -3], [-9, -3], [-9, 1], [-6, 1], [-6, -14], [-2, -14], [-2, -10], [2, -10], [2, -14], [6, -14], [6, 1], [9, 1], [9, -3], [14, -3], [14, 12]]))
  },
  roofs: {
    objective: design(shape([[-8, 11], [-8, 2], [-13, 2], [0, -9], [13, 2], [8, 2], [8, 11]])),
    majorObjective: design(shape([[-8, 12], [-8, 6], [-13, 6], [-6, 0], [-10, 0], [0, -14], [10, 0], [6, 0], [13, 6], [8, 6], [8, 12]]))
  }
};

export const figureUnitIconDesigns: Record<UnitType, IconDesign> = {
  infantry: design(shape([[-10, -12], [10, -12], [10, 1], [0, 13], [-10, 1]]), shape([[0, -12], [0, 13]], false)),
  cavalry: design(shape([[-7, 13], [-6, 3], [-12, 5], [-15, 0], [-5, -9], [-4, -15], [1, -10], [8, -6], [11, 3], [9, 13]])),
  fleet: design(shape([[-14, 4], [14, 4], [8, 12], [-8, 12]]), shape([[-1, -14], [11, 0], [-1, 0]])),
  artillery: design(shape([[-13, 6], [13, 6]], false), shape([[-7, 6], [9, -11]], false), shape([[5, -14], [13, -13], [12, -6]], false), shape([[-10, 6], [-13, 10], [-10, 13], [-7, 10]]), shape([[10, 6], [7, 10], [10, 13], [13, 10]]))
};

export const unitIconVersionEvent = "tabletop-unit-icons-changed";

export function FeatureIcon({ kind }: { kind: "majorObjective" | "objective" | "resourceSite" | "capacity" }) {
  return <IconDesignPaths design={getBoardIconDesign(kind)} />;
}

export function UnitIcon({ type }: { type: UnitType }) {
  return <IconDesignPaths design={getUnitIconDesign(type)} />;
}

export function FaceDownIcon({ x, y }: { x: number; y: number }) {
  return (
    <g className="facedown-icon" transform={`translate(${x} ${y})`}>
      <IconDesignPaths design={getBoardIconDesign("facedown")} />
    </g>
  );
}

export function OrderIcon({ kind, special }: { kind: OrderKind; special?: boolean }) {
  return (
    <>
      <IconDesignPaths design={getOrderIconDesign(kind)} />
      {special && <g className="special-star" transform="translate(-12 -12) scale(0.62)"><IconDesignPaths design={getBoardIconDesign("special")} /></g>}
    </>
  );
}

export function loadIconDesigns(): IconDesignLibrary {
  return {
    units: loadUnitIconDesigns(),
    orders: loadOrderIconDesigns(),
    board: loadBoardIconDesigns()
  };
}

function loadUnitIconDesigns(): Record<UnitType, IconDesign> {
  const saved = safeParseIconDesigns(window.localStorage.getItem(unitIconStorageKey), unitTypes);
  return Object.fromEntries(unitTypes.map((type) => [type, saved[type] ?? cloneIconDesign(defaultUnitIconDesigns[type])])) as Record<UnitType, IconDesign>;
}

function loadOrderIconDesigns(): Record<OrderKind, IconDesign> {
  const saved = safeParseIconDesigns(window.localStorage.getItem(orderIconStorageKey), orderKinds);
  return Object.fromEntries(orderKinds.map((kind) => [kind, saved[kind] ?? cloneIconDesign(defaultOrderIconDesigns[kind])])) as Record<OrderKind, IconDesign>;
}

function loadBoardIconDesigns(): Record<BoardIconKind, IconDesign> {
  const saved = safeParseIconDesigns(window.localStorage.getItem(boardIconStorageKey), boardIconKinds);
  return Object.fromEntries(boardIconKinds.map((kind) => [kind, saved[kind] ?? cloneIconDesign(defaultBoardIconDesigns[kind])])) as Record<BoardIconKind, IconDesign>;
}

function getUnitIconDesign(type: UnitType): IconDesign {
  if (loadBoardStyle().units === "figures") return figureUnitIconDesigns[type];
  return safeParseIconDesigns(window.localStorage.getItem(unitIconStorageKey), unitTypes)[type] ?? defaultUnitIconDesigns[type];
}

function getOrderIconDesign(kind: OrderKind): IconDesign {
  return safeParseIconDesigns(window.localStorage.getItem(orderIconStorageKey), orderKinds)[kind] ?? defaultOrderIconDesigns[kind];
}

export function getBoardIconDesign(kind: BoardIconKind): IconDesign {
  const castles = loadBoardStyle().castles;
  if (castles !== "shapes" && (kind === "objective" || kind === "majorObjective")) return castleIconSets[castles][kind];
  return safeParseIconDesigns(window.localStorage.getItem(boardIconStorageKey), boardIconKinds)[kind] ?? defaultBoardIconDesigns[kind];
}

function safeParseIconDesigns<T extends string>(value: string | null, allowed: readonly T[]): Partial<Record<T, IconDesign>> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as Partial<Record<T, IconDesign>>;
    return Object.fromEntries(Object.entries(parsed).filter(([type, design]) => allowed.includes(type as T) && isIconDesign(design))) as Partial<Record<T, IconDesign>>;
  } catch {
    return {};
  }
}

function isIconDesign(value: unknown): value is IconDesign {
  if (!value || typeof value !== "object") return false;
  const candidate = value as IconDesign;
  return typeof candidate.closed === "boolean"
    && Array.isArray(candidate.points)
    && candidate.points.every(isMapPoint)
    && (candidate.shapes === undefined || (Array.isArray(candidate.shapes) && candidate.shapes.every(isIconShape)));
}

function isIconShape(value: unknown): value is IconShape {
  if (!value || typeof value !== "object") return false;
  const candidate = value as IconShape;
  return typeof candidate.closed === "boolean" && Array.isArray(candidate.points) && candidate.points.every(isMapPoint);
}

function isMapPoint(value: unknown): value is MapPoint {
  return Array.isArray(value) && value.length === 2 && value.every((coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate));
}

export function iconDesignToPath(design: IconDesign): string {
  if (design.points.length === 0) return "";
  const [first, ...rest] = design.points;
  return [`M${formatPoint(first)}`, ...rest.map((point) => `L${formatPoint(point)}`), design.closed && design.points.length > 2 ? "Z" : ""].filter(Boolean).join(" ");
}

export function IconDesignPaths({ design }: { design: IconDesign }) {
  const shapes = (design.shapes?.length ?? 0) > 0
    ? design.shapes!
    : [{ points: design.points, closed: design.closed }];
  return <>{shapes.map((shape, index) => (
    <path
      key={index}
      d={iconDesignToPath(shape)}
      style={{
        fill: shape.fill,
        stroke: shape.stroke,
        strokeWidth: shape.strokeWidth,
        strokeLinecap: shape.strokeLinecap,
        strokeLinejoin: shape.strokeLinejoin
      }}
    />
  ))}</>;
}

function formatPoint(point: MapPoint): string {
  return `${roundIconCoordinate(point[0])},${roundIconCoordinate(point[1])}`;
}

export function roundIconCoordinate(value: number): number {
  return Math.round(value * 10) / 10;
}

export function cloneIconDesign(design: IconDesign): IconDesign {
  return {
    closed: design.closed,
    points: design.points.map((point) => [...point] as MapPoint),
    shapes: design.shapes?.map((shape) => ({ ...shape, points: shape.points.map((point) => [...point] as MapPoint) }))
  };
}

function cloneIconDesigns(designs: Record<UnitType, IconDesign>): Record<UnitType, IconDesign> {
  return Object.fromEntries(unitTypes.map((type) => [type, cloneIconDesign(designs[type])])) as Record<UnitType, IconDesign>;
}

function cloneOrderIconDesigns(designs: Record<OrderKind, IconDesign>): Record<OrderKind, IconDesign> {
  return Object.fromEntries(orderKinds.map((kind) => [kind, cloneIconDesign(designs[kind])])) as Record<OrderKind, IconDesign>;
}

export function cloneIconDesignLibrary(designs: IconDesignLibrary): IconDesignLibrary {
  return {
    units: cloneIconDesigns(designs.units),
    orders: cloneOrderIconDesigns(designs.orders),
    board: Object.fromEntries(boardIconKinds.map((kind) => [kind, cloneIconDesign(designs.board[kind])])) as Record<BoardIconKind, IconDesign>
  };
}
