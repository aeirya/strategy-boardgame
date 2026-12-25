import type { Unit } from "@tabletop/rules";
import type { MapPoint } from "./visualMap";

/**
 * The tiles a player chose for pieces. This is how the board looks to them, not a rule:
 * it stays in their browser and other players see the pieces in the default places.
 */
export type Placement = {
  orders: Record<string, MapPoint>;
  units: Record<string, MapPoint[]>;
};

export const emptyPlacement: Placement = { orders: {}, units: {} };

export function unitPlaceKey(areaId: string, unit: Pick<Unit, "playerKey" | "type">) {
  return `${areaId}|${unit.playerKey}:${unit.type}`;
}

const sameTile = (a: MapPoint, b: MapPoint) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;

/**
 * Gives every unit of an area a tile of its own: the chosen one if it is free, else the next
 * spare slot. `taken` holds tiles used by something else.
 */
export function layoutUnits(areaId: string, units: Unit[], chosen: Placement["units"], slots: MapPoint[], taken: MapPoint[] = []): MapPoint[] {
  const used = [...taken];
  const free = (point: MapPoint) => !used.some((other) => sameTile(other, point));
  const claim = (point: MapPoint) => {
    used.push(point);
    return point;
  };
  const picked = units.map((unit) => {
    const point = chosen[unitPlaceKey(areaId, unit)]?.find((candidate) => free(candidate) && slots.some((slot) => sameTile(slot, candidate)));
    return point && claim(point);
  });
  return picked.map((point, index) => {
    if (point) return point;
    const slot = slots.find(free);
    // More units than tiles: fan them out instead of stacking them exactly.
    return slot ? claim(slot) : [slots[index % slots.length][0], slots[index % slots.length][1] - 28];
  });
}

/** The middle of a hex given as an SVG `points` string. */
export function tileCenter(points: string): MapPoint {
  const pairs = points.trim().split(/\s+/).map((pair) => pair.split(",").map(Number));
  return [pairs.reduce((sum, [x]) => sum + x, 0) / pairs.length, pairs.reduce((sum, [, y]) => sum + y, 0) / pairs.length];
}

/**
 * Where an order token rests unless the player moves it: the preferred tile, or, if that would
 * hide the icons under the name, the nearest tile that keeps them in view.
 */
export function clearOfIcons(preferred: MapPoint, label: MapPoint, tiles: MapPoint[]): MapPoint {
  const clear = ([x, y]: MapPoint) => Math.abs(x - label[0]) >= 60 || Math.abs(y - label[1] - 25) >= 48;
  if (clear(preferred)) return preferred;
  const distance = ([x, y]: MapPoint) => Math.hypot(x - label[0], y - label[1]);
  return tiles.filter(clear).sort((a, b) => distance(a) - distance(b))[0] ?? preferred;
}
