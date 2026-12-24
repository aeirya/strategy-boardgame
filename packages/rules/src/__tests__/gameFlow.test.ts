import { describe, expect, it } from "vitest";
import { gameBundle } from "../data/board.js";
import { createInitialState, decide, getLegalAdvanceActions, getLegalDisruptActions, getLegalGatherActions, publicView, reduceEvents, specialOrderLimit } from "../engine.js";
import { applyGameModeState, prepareGameModeCommand, validateGameModeCommand } from "../modes.js";
import type { Command, GameState, Order, OrderKind, PlayerKey, Unit } from "../types.js";

const keys = gameBundle.players.map((player) => player.id);
const idOf = (playerKey: PlayerKey) => `p-${playerKey}`;
const infantry = (playerKey: PlayerKey): Unit => ({ playerKey, type: "infantry" });

function run(state: GameState, submitted: Command, modeId?: string): GameState {
  const command = prepareGameModeCommand(state, submitted, modeId);
  validateGameModeCommand(state, command, modeId);
  return applyGameModeState(reduceEvents(state, decide(state, command)), command, modeId);
}

function start(count = 3, modeId?: string): GameState {
  let state = createInitialState("flow", "seed");
  for (const playerKey of keys.slice(0, count)) {
    state = run(state, { type: "join", playerId: idOf(playerKey), name: playerKey, playerKey }, modeId);
    state = run(state, { type: "ready", playerId: idOf(playerKey), ready: true }, modeId);
  }
  return run(state, { type: "start" }, modeId);
}

function scenario(overrides: Partial<GameState>): GameState {
  const base = start();
  return { ...base, ...overrides, units: { ...Object.fromEntries(Object.keys(base.areas).map((area) => [area, []])), ...overrides.units } };
}

describe("game flow", () => {
  it("resolves every advance order, one per player per turn-order pass", () => {
    let state = scenario({
      phase: "advance",
      pending: { type: "advance", playerKey: "adur" },
      units: { adurGate: [infantry("adur")], tishtarTower: [infantry("adur")], wahramHold: [infantry("wahram")] },
      orders: { adurGate: { kind: "advance" }, tishtarTower: { kind: "advance" }, wahramHold: { kind: "advance" } }
    });
    state = run(state, { type: "advance", playerId: "p-adur", from: "adurGate", to: "whitePass", units: ["infantry"] });
    expect(state.pending).toEqual({ type: "advance", playerKey: "wahram" });
    state = run(state, { type: "advance", playerId: "p-wahram", from: "wahramHold", to: "redRoad", units: ["infantry"] });
    expect(state.pending).toEqual({ type: "advance", playerKey: "adur" });
    state = run(state, { type: "advance", playerId: "p-adur", from: "tishtarTower", to: "starSteppe", units: ["infantry"] });
    expect(state.phase).toBe("planning");
    expect(state.orders).toEqual({});
  });

  it("passing gives up the player's remaining orders of that kind", () => {
    let state = scenario({
      phase: "gather",
      pending: { type: "gather", playerKey: "adur" },
      units: { adurGate: [infantry("adur")], whitePass: [infantry("adur")], mihrCourt: [infantry("mihr")] },
      orders: { adurGate: { kind: "gather" }, whitePass: { kind: "gather" }, mihrCourt: { kind: "gather" } }
    });
    state = run(state, { type: "skipGather", playerId: "p-adur" });
    expect(state.pending).toEqual({ type: "gather", playerKey: "mihr" });
    expect(Object.keys(state.orders)).toEqual(["mihrCourt"]);
  });

  it("ends the game immediately when an uncontested advance reaches the score target", () => {
    let state = scenario({
      phase: "advance",
      pending: { type: "advance", playerKey: "adur" },
      units: { adurGate: [infantry("adur")], mihrCourt: [infantry("mihr")] },
      orders: { adurGate: { kind: "advance" }, mihrCourt: { kind: "advance" } },
      control: { adurGate: "adur", tishtarTower: "adur", starSteppe: "adur", crossroads: "adur" }
    });
    state = run(state, { type: "advance", playerId: "p-adur", from: "adurGate", to: "whitePass", units: ["infantry"] });
    expect(state).toMatchObject({ phase: "complete", winner: "adur", pending: null });
  });

  it("only transfers control and score once combat is resolved, then lets the result be dismissed", () => {
    let state = scenario({
      phase: "advance",
      pending: { type: "advance", playerKey: "adur" },
      units: { whitePass: [infantry("adur"), { playerKey: "adur", type: "cavalry" }], crossroads: [infantry("mihr")] },
      orders: { whitePass: { kind: "advance" }, crossroads: { kind: "defend" } },
      control: { adurGate: "adur", tishtarTower: "adur", starSteppe: "adur", whitePass: "adur", crossroads: "mihr" }
    });
    state = run(state, { type: "advance", playerId: "p-adur", from: "whitePass", to: "crossroads", units: ["infantry", "cavalry"] });
    expect(state.control.crossroads).toBe("mihr");
    expect(state.winner).toBeNull();

    state = run(state, { type: "playCombatCard", playerId: "p-adur", cardId: "adur-vanguard" });
    // Opponents see that a card is locked, but not which one.
    const seen = publicView(state, "p-mihr");
    expect(seen.combat?.committedPlayerKeys).toEqual(["adur"]);
    expect(JSON.stringify([seen.combat?.chosenCards, seen.players.map((player) => player.usedCombatCards)])).not.toContain("adur-vanguard");

    state = run(state, { type: "playCombatCard", playerId: "p-mihr", cardId: "mihr-seer" });
    expect(state).toMatchObject({ phase: "complete", winner: "adur" });
    expect(state.orders.crossroads).toBeUndefined();
    state = run(state, { type: "continueCombat", playerId: "p-mihr" });
    expect(state).toMatchObject({ phase: "complete", winner: "adur", combat: null });
  });

  it("returns the full hand after the last combat card is used", () => {
    const base = start();
    const hand = base.players[0].hand;
    let state = scenario({
      phase: "advance",
      pending: { type: "advance", playerKey: "adur" },
      players: base.players.map((player) => player.playerKey === "adur" ? { ...player, usedCombatCards: hand.slice(1) } : player),
      units: { whitePass: [infantry("adur")], crossroads: [infantry("mihr")] },
      orders: { whitePass: { kind: "advance" } }
    });
    state = run(state, { type: "advance", playerId: "p-adur", from: "whitePass", to: "crossroads", units: ["infantry"] });
    state = run(state, { type: "playCombatCard", playerId: "p-adur", cardId: hand[0] });
    state = run(state, { type: "playCombatCard", playerId: "p-mihr", cardId: "mihr-seer" });
    expect(state.players[0].usedCombatCards).toEqual([]);
    expect(state.players[1].usedCombatCards).toEqual(["mihr-seer"]);
  });

  it("recruits a unit in an objective area instead of collecting", () => {
    const state = scenario({
      phase: "gather",
      pending: { type: "gather", playerKey: "adur" },
      units: { adurGate: [infantry("adur")] },
      orders: { adurGate: { kind: "gather" } }
    });
    expect(getLegalGatherActions(state, "p-adur")[0].recruits).toContainEqual({ unit: "cavalry", cost: 4 });
    const next = run(state, { type: "gather", playerId: "p-adur", area: "adurGate", recruit: "cavalry" });
    expect(next.units.adurGate.map((unit) => unit.type)).toEqual(["infantry", "cavalry"]);
    expect(next.players[0].resource).toBe(1);

    const poor = { ...state, players: state.players.map((player) => ({ ...player, resource: 1 })) };
    expect(getLegalGatherActions(poor, "p-adur")[0].recruits).toEqual([]);
    expect(() => decide(poor, { type: "gather", playerId: "p-adur", area: "adurGate", recruit: "infantry" })).toThrow(/not enough/i);
  });

  it("passes over eliminated players when planning", () => {
    let state = scenario({ units: { adurGate: [infantry("adur")], wahramHold: [infantry("wahram")] } });
    state = run(state, { type: "placeOrders", playerId: "p-adur", orders: { adurGate: { kind: "defend" } } });
    expect(state.pending).toEqual({ type: "placeOrders", playerKey: "wahram" });
    state = run(state, { type: "placeOrders", playerId: "p-wahram", orders: { wahramHold: { kind: "defend" } } });
    expect(state.phase).toBe("reveal");
  });

  it("hides planned orders from spectators", () => {
    let state = start();
    state = run(state, { type: "placeOrders", playerId: "p-adur", orders: { adurGate: { kind: "defend" }, westernSea: { kind: "support" } } });
    expect(publicView(state).orders).toEqual({});
    expect(Object.keys(publicView(state, "p-adur").orders)).toHaveLength(2);
  });

  it("keeps the winner of a mode that ends on the round limit", () => {
    let state = { ...start(3, "three-houses"), tracks: { ...start(3, "three-houses").tracks, round: gameBundle.rules.maxRounds } };
    expect(state.scoreTarget).toBe(4);
    for (const playerKey of keys.slice(0, 3)) {
      const orders = Object.fromEntries(Object.keys(state.units).filter((area) => state.units[area].some((unit) => unit.playerKey === playerKey)).map((area) => [area, { kind: "defend" as const }]));
      state = run(state, { type: "placeOrders", playerId: idOf(playerKey), orders }, "three-houses");
    }
    state = run(state, { type: "revealOrders", playerId: "p-adur" }, "three-houses");
    expect(state.phase).toBe("complete");
    expect(state.winner).not.toBeNull();
  });

  it.each([[undefined, 3], [undefined, 6], ["three-houses", 3]] as const)("plays random legal games to completion (mode %s, %i players)", (modeId, count) => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const random = prng(seed);
      let state = start(count, modeId);
      let steps = 0;
      while (state.phase !== "complete" || state.combat) {
        expect(++steps, `seed ${seed} stalled in ${state.phase}`).toBeLessThan(3000);
        state = run(state, randomCommand(state, random, modeId), modeId);
        for (const [area, units] of Object.entries(state.units)) {
          const owners = new Set(units.map((unit) => unit.playerKey));
          if (owners.size > 1) expect(state.combat?.area).toBe(area);
        }
        expect(state.players.every((player) => player.resource >= 0)).toBe(true);
      }
      expect(state.winner).not.toBeNull();
    }
  });
});

function prng(seed: number) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

function randomCommand(state: GameState, random: () => number, modeId?: string): Command {
  const pick = <T,>(items: T[]): T => items[Math.floor(random() * items.length)];
  if (state.combat) {
    const combat = state.combat;
    if (combat.status === "revealed") return { type: "continueCombat", playerId: idOf(combat.defender) };
    const chooser = state.players.find((player) => [combat.attacker, combat.defender].includes(player.playerKey) && !combat.committedPlayerKeys.includes(player.playerKey))!;
    return { type: "playCombatCard", playerId: chooser.id, cardId: pick(chooser.hand.filter((card) => !chooser.usedCombatCards.includes(card))) };
  }
  if (state.phase === "reveal") return { type: "revealOrders", playerId: state.players[0].id };
  const player = state.players.find((candidate) => candidate.playerKey === state.pending!.playerKey)!;
  const playerId = player.id;
  if (state.phase === "planning") {
    const mode = modeId ? gameBundle.rules.modes![modeId] : undefined;
    const kinds: OrderKind[] = mode?.allowedOrderKinds ?? ["advance", "advance", "defend", "support", "disrupt", "gather"];
    let specials = mode?.allowSpecialOrders === false ? 0 : specialOrderLimit(state, player.playerKey);
    const areas = Object.keys(state.units).filter((area) => state.units[area].some((unit) => unit.playerKey === player.playerKey));
    return { type: "placeOrders", playerId, orders: Object.fromEntries(areas.map((area): [string, Order] => [area, { kind: pick(kinds), ...(random() < 0.3 && specials-- > 0 ? { special: true } : {}) }])) };
  }
  if (state.phase === "disrupt") {
    const action = pick(getLegalDisruptActions(state, playerId).filter((candidate) => candidate.targets.length > 0));
    return { type: "disrupt", playerId, from: action.from, target: pick(action.targets) };
  }
  if (state.phase === "advance") {
    const action = pick(getLegalAdvanceActions(state, playerId).filter((candidate) => candidate.destinations.length > 0));
    const to = pick(action.destinations);
    const units = action.units.filter((unit) => action.unitDestinations[unit]?.includes(to));
    const command: Command = { type: "advance", playerId, from: action.from, to, units };
    try {
      decide(state, command);
      return command;
    } catch {
      return { type: "advance", playerId, from: action.from, to, units: units.slice(0, 1) };
    }
  }
  const action = pick(getLegalGatherActions(state, playerId));
  return { type: "gather", playerId, area: action.area, recruit: action.recruits.length ? pick(action.recruits).unit : undefined };
}
