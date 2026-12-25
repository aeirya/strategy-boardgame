import { describe, expect, it } from "vitest";
import type { GameState, Unit } from "@tabletop/rules";
import { availableOrder, canUseOrder, commitHistory, createHistory, cycleOrder, moveOrder, orderKindForUnitDrag, placeOrder, redoHistory, removeOrder, undoHistory } from "./planningOrders";

describe("planning order drafts", () => {
  it("cycles variants only when inventory and special allowance permit it", () => {
    expect(cycleOrder({ kind: "advance" }, 1, {}, 1)).toEqual({ kind: "advance", special: true });
    expect(cycleOrder({ kind: "advance" }, 1, { a: { kind: "defend", special: true } }, 1)).toEqual({ kind: "advance" });
    expect(cycleOrder({ kind: "advance", special: true }, -1, {}, 1)).toEqual({ kind: "advance" });
  });

  it("restores inventory when replacing and removing an order", () => {
    const placed = placeOrder(createHistory().present, "a", { kind: "advance", special: true });
    expect(canUseOrder(placed.orders, { kind: "advance", special: true }, 3)).toBe(false);
    expect(canUseOrder(placed.orders, { kind: "advance", special: true }, 3, "a")).toBe(true);
    expect(canUseOrder(removeOrder(placed, "a").orders, { kind: "advance", special: true }, 3)).toBe(true);
  });

  it("swaps two tokens using one draft mutation", () => {
    const start = { orders: { a: { kind: "advance" as const }, b: { kind: "disrupt" as const } }, positions: {} };
    expect(moveOrder(start, "a", "b").orders).toEqual({ a: { kind: "disrupt" }, b: { kind: "advance" } });
  });

  it("undoes and redoes placement, replacement, move, and clear snapshots", () => {
    let history = createHistory();
    history = commitHistory(history, placeOrder(history.present, "a", { kind: "advance" }));
    history = commitHistory(history, placeOrder(history.present, "a", { kind: "defend" }));
    history = commitHistory(history, moveOrder(history.present, "a", "b"));
    history = commitHistory(history, { orders: {}, positions: {} });
    history = undoHistory(history);
    expect(history.present.orders).toEqual({ b: { kind: "defend" } });
    history = redoHistory(history);
    expect(history.present.orders).toEqual({});
  });
});

describe("ordering by dragging a unit", () => {
  const state = {
    areas: {
      home: { adjacent: ["ally", "empty", "water"], type: "land" },
      ally: { adjacent: ["home"], type: "land" },
      empty: { adjacent: ["home"], type: "land" },
      far: { adjacent: [], type: "land" },
      water: { adjacent: ["home"], type: "sea" }
    },
    units: { ally: [{ playerKey: "a", type: "infantry" }] }
  } as unknown as GameState;
  const unit = { playerKey: "a", type: "infantry" } as Unit;

  it("supports a friendly neighbour and marches elsewhere it can reach", () => {
    expect(orderKindForUnitDrag(state, unit, "home", "ally")).toBe("support");
    expect(orderKindForUnitDrag(state, unit, "home", "empty")).toBe("advance");
    expect(orderKindForUnitDrag(state, unit, "home", "water")).toBeNull();
    expect(orderKindForUnitDrag(state, unit, "home", "far")).toBeNull();
  });

  it("turns the token over when the wanted side is used up", () => {
    const used = { x: { kind: "defend" as const }, y: { kind: "defend" as const } };
    expect(availableOrder(used, { kind: "defend" }, 1)).toEqual({ kind: "defend", special: true });
    expect(availableOrder(used, { kind: "defend" }, 0)).toBeNull();
  });
});
