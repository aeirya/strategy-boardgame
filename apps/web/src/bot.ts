import {
  combatCardsById,
  decide,
  getLegalAdvanceActions,
  getLegalDisruptActions,
  getLegalGatherActions,
  specialOrderLimit,
  type Command,
  type GameState,
  type Order,
  type PlayerKey,
  type UnitType
} from "@tabletop/rules";
import { fixedOrders } from "./gameMode";
import { hasPlayerKeyUnit } from "./interaction";
import { canUseOrder, orderFamilies } from "./planningOrders";

const unitStrength: Record<UnitType, number> = { infantry: 1, cavalry: 2, fleet: 1, artillery: 0 };

export function botId(playerKey: PlayerKey) {
  return `ai-${playerKey}`;
}

export function isBot(playerId: string) {
  return playerId.startsWith("ai-");
}

/** The next command an AI player owes the game, or null when it is waiting for a person. */
export function nextBotCommand(state: GameState, humanPlayerId: string): Command | null {
  if (state.combat) {
    const fighters = state.players.filter((player) => player.playerKey === state.combat?.attacker || player.playerKey === state.combat?.defender);
    if (state.combat.status === "revealed") return fighters.every((player) => isBot(player.id)) ? { type: "continueCombat", playerId: fighters[0].id } : null;
    const bot = fighters.find((player) => isBot(player.id) && !state.combat?.committedPlayerKeys.includes(player.playerKey));
    return bot ? combatCardCommand(state, bot.id) : null;
  }
  if (state.phase === "reveal") return { type: "revealOrders", playerId: humanPlayerId };
  const player = state.players.find((candidate) => candidate.playerKey === state.pending?.playerKey);
  return player && isBot(player.id) ? nextPlayerCommand(state, player.id) : null;
}

/** A reasonable next step for any player; also powers the "auto-play" assist. */
export function nextPlayerCommand(state: GameState, playerId: string): Command | null {
  if (state.phase === "reveal") return { type: "revealOrders", playerId };
  const playerKey = state.players.find((player) => player.id === playerId)?.playerKey;
  if (!playerKey || state.pending?.playerKey !== playerKey) return null;
  switch (state.pending.type) {
    case "placeOrders":
      return { type: "placeOrders", playerId, orders: suggestOrders(state, playerId) };
    case "disrupt": {
      const action = getLegalDisruptActions(state, playerId).find((candidate) => candidate.targets.length > 0);
      return action ? { type: "disrupt", playerId, from: action.from, target: action.targets[0] } : { type: "skipDisrupt", playerId };
    }
    case "advance":
      return advanceCommand(state, playerId, playerKey) ?? { type: "skipAdvance", playerId };
    case "gather": {
      const action = getLegalGatherActions(state, playerId)[0];
      if (!action) return { type: "skipGather", playerId };
      const recruit = action.recruits.find(({ unit }) => unit === "cavalry") ?? action.recruits.find(({ unit }) => unit === "infantry");
      return { type: "gather", playerId, area: action.area, ...(recruit ? { recruit: recruit.unit } : {}) };
    }
    default:
      return null;
  }
}

export function suggestOrders(state: GameState, playerId: string): Record<string, Order> {
  const playerKey = state.players.find((player) => player.id === playerId)?.playerKey;
  if (!playerKey) return {};
  const fixed = fixedOrders(state, playerId);
  if (fixed) return fixed;

  const limit = specialOrderLimit(state, playerKey);
  const resource = state.players.find((player) => player.id === playerId)?.resource ?? 0;
  const landUnits = Object.values(state.units).flat().filter((unit) => unit.playerKey === playerKey && unit.type !== "fleet").length;
  const orders: Record<string, Order> = {};
  const areas = Object.keys(state.units)
    .filter((area) => hasPlayerKeyUnit(state, area, playerKey))
    .map((area) => ({ area, value: bestMove(state, playerKey, area)?.value ?? 0 }))
    .sort((left, right) => right.value - left.value);
  for (const { area, value } of areas) {
    const { type, objective } = state.areas[area];
    // Once an attack is planned, a small army raises reinforcements before pushing everywhere.
    const reinforce = type === "land" && !!objective && landUnits < 4 && resource >= 2
      && Object.values(orders).some((order) => order.kind === "advance") && !Object.values(orders).some((order) => order.kind === "gather");
    const preferences: Order["kind"][] = value > 0 && !reinforce
      ? ["advance", "defend"]
      : type === "land" && objective ? ["gather", "defend"] : ["support", "defend"];
    const candidates = [...preferences, ...orderFamilies.map((family) => family.kind)]
      .flatMap((kind): Order[] => kind === "advance" ? [{ kind, special: true }, { kind }] : [{ kind }, { kind, special: true }]);
    orders[area] = candidates.find((order) => canUseOrder(orders, order, limit)) ?? { kind: "defend" };
  }
  return Object.fromEntries(Object.entries(orders).map(([area, order]) => [area, order.special ? order : { kind: order.kind }]));
}

function combatCardCommand(state: GameState, playerId: string): Command | null {
  const player = state.players.find((candidate) => candidate.id === playerId);
  const combat = state.combat;
  if (!player || !combat) return null;
  const cards = player.hand
    .filter((card) => !player.usedCombatCards.includes(card))
    .sort((left, right) => (combatCardsById[right]?.strength ?? 0) - (combatCardsById[left]?.strength ?? 0));
  const lead = (combat.attackerBaseStrength - combat.defenderBaseStrength) * (player.playerKey === combat.attacker ? 1 : -1);
  // Save strong cards for battles they can actually swing.
  const cardId = Math.abs(lead) > 4 ? cards.at(-1) : cards[0];
  return cardId ? { type: "playCombatCard", playerId, cardId } : null;
}

function advanceCommand(state: GameState, playerId: string, playerKey: PlayerKey): Command | null {
  const moves = getLegalAdvanceActions(state, playerId)
    .flatMap((action) => rankedMoves(state, playerKey, action.from))
    .sort((left, right) => right.value - left.value);
  for (const move of moves) {
    const command: Command = { type: "advance", playerId, from: move.from, moves: [{ to: move.to, units: move.units }] };
    try {
      decide(state, command);
      return command;
    } catch {
      // Not allowed right now (for example the army limit); try the next idea.
    }
  }
  return null;
}

type Move = { from: string; to: string; units: UnitType[]; value: number };

function bestMove(state: GameState, playerKey: PlayerKey, from: string): Move | undefined {
  return rankedMoves(state, playerKey, from)[0];
}

function rankedMoves(state: GameState, playerKey: PlayerKey, from: string): Move[] {
  const units = (state.units[from] ?? []).filter((unit) => unit.playerKey === playerKey).map((unit) => unit.type);
  return state.areas[from].adjacent.flatMap((to): Move[] => {
    const movable = units.filter((unit) => (unit === "fleet" ? "sea" : "land") === state.areas[to].type);
    if (movable.length === 0) return [];
    const gain = state.areas[to].objective && state.control[to] !== playerKey ? 10 : 0;
    const enemies = (state.units[to] ?? []).filter((unit) => unit.playerKey !== playerKey);
    if (enemies.length > 0) {
      const lead = strength(movable) - strength(enemies.map((unit) => unit.type));
      return gain && lead >= 0 ? [{ from, to, units: movable, value: gain + lead - 3 }] : [];
    }
    if (gain) return [{ from, to, units: movable.slice(0, 1), value: gain }];
    // Nothing to take next door: walk towards the closest objective instead.
    const distance = objectiveDistance(state, playerKey, to);
    return distance < objectiveDistance(state, playerKey, from) ? [{ from, to, units: movable, value: 1 / distance }] : [];
  }).sort((left, right) => right.value - left.value);
}

function strength(units: UnitType[]) {
  return units.reduce((sum, unit) => sum + unitStrength[unit], 0);
}

function objectiveDistance(state: GameState, playerKey: PlayerKey, from: string) {
  const seen = new Set([from]);
  let frontier = [from];
  for (let distance = 1; frontier.length > 0; distance += 1) {
    frontier = frontier.flatMap((area) => state.areas[area].adjacent).filter((area) => state.areas[area].type === "land" && !seen.has(area) && seen.add(area));
    if (frontier.some((area) => state.areas[area].objective && state.control[area] !== playerKey)) return distance;
  }
  return Infinity;
}
