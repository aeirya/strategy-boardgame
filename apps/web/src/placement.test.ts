import type { Unit } from "@tabletop/rules";
import { describe, expect, it } from "vitest";
import { clearOfIcons, layoutUnits, tileCenter, unitPlaceKey } from "./placement";
import type { MapPoint } from "./visualMap";

const infantry: Unit = { playerKey: "a", type: "infantry" };
const slots: MapPoint[] = [[0, 0], [10, 0], [20, 0], [30, 0]];

describe("layoutUnits", () => {
  it("puts a unit on its chosen tile and the rest on spare slots", () => {
    const chosen = { [unitPlaceKey("x", infantry)]: [[20, 0] as MapPoint] };
    expect(layoutUnits("x", [infantry, infantry], chosen, slots)).toEqual([[20, 0], [0, 0]]);
  });

  it("skips taken tiles and ignores a tile outside the area", () => {
    const chosen = { [unitPlaceKey("x", infantry)]: [[99, 0] as MapPoint] };
    expect(layoutUnits("x", [infantry], chosen, slots, [[0, 0]])).toEqual([[10, 0]]);
  });

  it("moves an order token off the icons under a territory's name", () => {
    const tiles: MapPoint[] = [[0, 30], [0, -70], [140, 0]];
    expect(clearOfIcons([0, 30], [0, 0], tiles)).toEqual([0, -70]);
    expect(clearOfIcons([140, 0], [0, 0], tiles)).toEqual([140, 0]);
  });

  it("finds the middle of a tile", () => {
    expect(tileCenter("0,0 10,0 10,10 0,10")).toEqual([5, 5]);
  });
});
