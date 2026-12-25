import { combatCardsById, combatCardsFor, playerTheme, gameBundle, playerKeys, placeholderAreas, startingUnits } from "./data/board.js";
import type {
  Command,
  Event,
  GameState,
  PlayerKey,
  LegalGatherAction,
  LegalAdvanceAction,
  LegalOrderPlacement,
  LegalDisruptAction,
  AdvanceMove,
  Order,
  OrderKind,
  PendingAction,
  Phase,
  RecruitableUnit,
  Unit,
  UnitType
} from "./types.js";

type ActionPhase = "disrupt" | "advance" | "gather";

const unitStrength: Record<Exclude<UnitType, "artillery">, number> = {
  infantry: 1,
  cavalry: 2,
  fleet: 1
};

const capacityLimits: Record<number, number[]> = {
  0: [2, 2],
  1: [2, 2, 2],
  2: [3, 2, 2],
  3: [3, 2, 2, 2],
  4: [3, 3, 2, 2],
  5: [4, 3, 2, 2],
  6: [4, 3, 2, 2, 2]
};

const orderKinds: OrderKind[] = ["advance", "defend", "support", "disrupt", "gather"];

const orderModifier = (order?: Order): number => {
  if (!order) return 0;
  if (order.kind === "advance") return order.special ? 1 : -1;
  if (order.kind === "defend") return order.special ? 2 : 1;
  if (order.kind === "support") return order.special ? 1 : 0;
  return 0;
};

export function createInitialState(gameId: string, seed = cryptoSafeSeed()): GameState {
  const score = Object.fromEntries(playerKeys.map((playerKey) => [playerKey, 0])) as Record<PlayerKey, number>;
  const capacity = Object.fromEntries(playerKeys.map((playerKey) => [playerKey, gameBundle.rules.initialCapacity])) as Record<PlayerKey, number>;
  return {
    id: gameId,
    seed,
    phase: "lobby",
    players: [],
    areas: placeholderAreas,
    units: Object.fromEntries(Object.keys(placeholderAreas).map((id) => [id, []])) as Record<string, Unit[]>,
    orders: {},
    control: {},
    tracks: {
      round: 1,
      score,
      capacity,
      turnOrder: [...playerKeys],
      combatOrder: [...playerKeys],
      specialOrderOrder: [...playerKeys],
      threat: gameBundle.rules.initialThreat
    },
    log: ["Game created."],
    pending: null,
    combat: null,
    scoreTarget: gameBundle.rules.scoreTarget,
    winner: null
  };
}

export function decide(state: GameState, command: Command): Event[] {
  if (state.winner && command.type !== "continueCombat") throw new Error("Game is complete.");

  switch (command.type) {
    case "join":
      assertPhase(state, "lobby");
      if (state.players.some((player) => player.id === command.playerId)) throw new Error("Player already joined.");
      if (state.players.some((player) => player.playerKey === command.playerKey)) throw new Error(`${gameBundle.ui.playerLabel} already taken.`);
      if (!playerKeys.includes(command.playerKey)) throw new Error("Unknown player.");
      if (state.players.length >= gameBundle.rules.maxPlayers) throw new Error("Game is full.");
      return [{
        type: "playerJoined",
        player: {
          id: command.playerId,
          name: command.name,
          playerKey: command.playerKey,
          ready: false,
          resource: gameBundle.rules.initialResource,
          hand: initialCombatCards(command.playerKey),
          usedCombatCards: []
        }
      }];

    case "ready":
      requirePlayer(state, command.playerId);
      assertPhase(state, "lobby");
      return [{ type: "playerReadyChanged", playerId: command.playerId, ready: command.ready }];

    case "start": {
      assertPhase(state, "lobby");
      if (state.players.length < gameBundle.rules.minPlayers) throw new Error(`At least ${gameBundle.rules.minPlayers} players are required.`);
      if (!state.players.every((player) => player.ready)) throw new Error("All players must be ready.");
      const activePlayerKeys = state.players.map((player) => player.playerKey);
      const setupState = setupBoard({ ...state, phase: "setup", tracks: reorderTracks(state, activePlayerKeys) }, activePlayerKeys);
      return [
        { type: "gameStarted", playerKeys: activePlayerKeys },
        { type: "scoreUpdated", score: countScore(setupState, activePlayerKeys), winner: null },
        { type: "phaseChanged", phase: "planning", pending: nextPlanner(setupState) }
      ];
    }

    case "startCombatTest": {
      assertPhase(state, "lobby");
      const player = requirePlayer(state, command.playerId);
      if (state.players.length < 2 || !state.players.every((candidate) => candidate.ready)) throw new Error("Combat test needs two or more ready players.");
      const activePlayerKeys = state.players.map((candidate) => candidate.playerKey);
      const defender = activePlayerKeys.find((candidate) => candidate !== player.playerKey) as PlayerKey | undefined;
      const support = activePlayerKeys.find((candidate) => candidate !== player.playerKey && candidate !== defender) ?? player.playerKey;
      if (!defender) throw new Error("Combat test needs an opposing player.");
      return [{ type: "combatTestStarted", playerKeys: activePlayerKeys, attacker: player.playerKey, defender, support }];
    }

    case "placeOrders": {
      const player = requirePlayer(state, command.playerId);
      assertPhase(state, "planning");
      if (state.pending?.type !== "placeOrders" || state.pending.playerKey !== player.playerKey) throw new Error("Not this player's order window.");
      validateOrders(state, player.playerKey, command.orders);
      const pending = nextPlanner(state, player.playerKey);
      return [
        { type: "ordersPlaced", playerKey: player.playerKey, orders: command.orders },
        { type: "phaseChanged", phase: pending ? "planning" : "reveal", pending }
      ];
    }

    case "revealOrders": {
      requirePlayer(state, command.playerId);
      assertPhase(state, "reveal");
      return [
        { type: "ordersRevealed" },
        ...enterActionPhaseEvents(state, "disrupt")
      ];
    }

    case "skipDisrupt":
      return passActionPhase(state, command.playerId, "disrupt");

    case "disrupt": {
      const player = requireCurrentAction(state, command.playerId, "disrupt");
      const fromOrder = state.orders[command.from];
      const targetOrder = state.orders[command.target];
      if (!fromOrder || fromOrder.kind !== "disrupt") throw new Error("Source area does not have a disrupt order.");
      if (!targetOrder || !canDisruptOrder(fromOrder, targetOrder) || !hasEnemyUnits(state, command.target, player.playerKey)) throw new Error("Target order cannot be disrupted.");
      assertOwnOccupiedArea(state, player.playerKey, command.from);
      assertCanDisruptArea(state, command.from, command.target);
      const targetPlayerKey = controllerForArea(state, command.target);
      const events: Event[] = [
        { type: "orderRemoved", area: command.target },
        { type: "orderRemoved", area: command.from }
      ];
      if (targetOrder.kind === "gather") {
        events.push({ type: "resourceAdjusted", playerKey: player.playerKey, amount: 1, reason: "disrupted a gather order" });
        if (targetPlayerKey && targetPlayerKey !== player.playerKey) {
          events.push({ type: "resourceAdjusted", playerKey: targetPlayerKey, amount: -1, reason: "gather order was disrupted" });
        }
      }
      events.push(...advanceActionEvents(reduceEvents(state, events), player.playerKey, "disrupt"));
      return events;
    }

    case "skipAdvance":
      return passActionPhase(state, command.playerId, "advance");

    case "advance": {
      const player = requireCurrentAction(state, command.playerId, "advance");
      const order = state.orders[command.from];
      if (!order || order.kind !== "advance") throw new Error("Source area does not have an advance order.");
      assertOwnOccupiedArea(state, player.playerKey, command.from);
      const moves = normalizeAdvanceCommand(command);
      if (moves.length === 0) throw new Error("Advance must move at least one unit.");
      const moving = takeUnits(state.units[command.from] ?? [], player.playerKey, moves.flatMap((move) => move.units));
      const movingByDestination = allocateAdvanceUnits(moving, moves);
      const enemyMoves = movingByDestination.filter((move) => hasEnemyUnits(state, move.to, player.playerKey));
      if (enemyMoves.length > 1) throw new Error("An advance may enter only one enemy-occupied area.");
      for (const move of movingByDestination) {
        assertAdjacent(state, command.from, move.to);
        assertCanMoveUnits(state, command.from, move.to, move.units);
      }

      const events: Event[] = movingByDestination.map((move) => ({
        type: "unitsMoved",
        from: command.from,
        to: move.to,
        units: move.units,
        playerKey: player.playerKey
      }));
      events.push({ type: "orderRemoved", area: command.from });

      const enemyMove = enemyMoves[0];
      if (enemyMove) {
        const targetUnits = state.units[enemyMove.to] ?? [];
        const defender = targetUnits.find((unit) => unit.playerKey !== player.playerKey)?.playerKey;
        if (!defender) throw new Error("Enemy area has no defender.");
        const sides = battleStrengths(state, enemyMove.units, order, enemyMove.to, player.playerKey, defender);
        events.push({
          type: "combatStarted",
          combat: {
            area: enemyMove.to,
            attacker: player.playerKey,
            defender,
            attackerBaseStrength: sides.attacker,
            defenderBaseStrength: sides.defender,
            chosenCards: {},
            committedPlayerKeys: [],
            status: "choosing"
          }
        });
      }
      const nextState = reduceEvents(state, events);
      assertCapacityLimit(state, nextState, player.playerKey);
      if (!enemyMove) {
        const winner = findWinner(nextState);
        events.push({ type: "scoreUpdated", score: countScore(nextState, activePlayerKeys(nextState)), winner });
        if (!winner) events.push(...advanceActionEvents(nextState, player.playerKey, "advance"));
      }
      return events;
    }

    case "playCombatCard": {
      const player = requirePlayer(state, command.playerId);
      const combat = state.combat;
      if (!combat || combat.status !== "choosing") throw new Error("No combat card choice is active.");
      if (player.playerKey !== combat.attacker && player.playerKey !== combat.defender) throw new Error("This player is not in the combat.");
      if (combat.committedPlayerKeys.includes(player.playerKey)) throw new Error("Combat card is already locked.");
      if (!player.hand.includes(command.cardId) || player.usedCombatCards.includes(command.cardId)) throw new Error("Combat card is not available.");
      const events: Event[] = [{ type: "combatCardChosen", playerKey: player.playerKey, cardId: command.cardId }];
      const choosingState = reduceEvents(state, events);
      const nextCombat = choosingState.combat;
      if (!nextCombat || nextCombat.committedPlayerKeys.length < 2) return events;
      const attackerStrength = nextCombat.attackerBaseStrength + combatCardStrength(nextCombat.chosenCards[nextCombat.attacker]);
      const defenderStrength = nextCombat.defenderBaseStrength + combatCardStrength(nextCombat.chosenCards[nextCombat.defender]);
      const winner = compareCombat(choosingState, nextCombat.attacker, nextCombat.defender, attackerStrength, defenderStrength);
      events.push({ type: "combatResolved", area: nextCombat.area, attacker: nextCombat.attacker, defender: nextCombat.defender, winner, attackerStrength, defenderStrength });
      const resolvedState = reduceEvents(state, events);
      events.push({ type: "scoreUpdated", score: countScore(resolvedState, activePlayerKeys(resolvedState)), winner: findWinner(resolvedState) });
      return events;
    }

    case "continueCombat": {
      const player = requirePlayer(state, command.playerId);
      const combat = state.combat;
      if (!combat || combat.status !== "revealed") throw new Error("Combat is not ready to continue.");
      if (player.playerKey !== combat.attacker && player.playerKey !== combat.defender) throw new Error("This player is not in the combat.");
      const events: Event[] = [{ type: "combatEnded" }];
      if (!state.winner) events.push(...advanceActionEvents(reduceEvents(state, events), combat.attacker, "advance"));
      return events;
    }

    case "skipGather":
      return passActionPhase(state, command.playerId, "gather");

    case "gather": {
      const player = requireCurrentAction(state, command.playerId, "gather");
      const order = state.orders[command.area];
      if (!order || order.kind !== "gather") throw new Error("Area does not have a gather order.");
      assertOwnOccupiedArea(state, player.playerKey, command.area);
      const events: Event[] = [];
      if (command.recruit) {
        const cost = gameBundle.rules.recruitCosts?.[command.recruit];
        if (cost === undefined || !state.areas[command.area]?.objective || state.areas[command.area].type !== "land") throw new Error("That unit cannot be recruited here.");
        if (player.resource < cost) throw new Error("Not enough resources to recruit that unit.");
        events.push({ type: "unitRecruited", playerKey: player.playerKey, area: command.area, unit: command.recruit, cost });
        assertCapacityLimit(state, reduceEvents(state, events), player.playerKey);
      } else {
        events.push({ type: "resourceCollected", playerKey: player.playerKey, area: command.area, amount: gatherResourceAmount(state, command.area) });
      }
      events.push({ type: "orderRemoved", area: command.area });
      events.push(...advanceActionEvents(reduceEvents(state, events), player.playerKey, "gather"));
      return events;
    }
  }
}

export function reduceEvents(state: GameState, events: Event[]): GameState {
  return events.reduce(reduceEvent, state);
}

export function publicView(state: GameState, playerId?: string): GameState {
  const player = playerId ? state.players.find((candidate) => candidate.id === playerId) : undefined;
  let view = state;
  if (state.combat?.status === "choosing") {
    const ownChoice = player ? state.combat.chosenCards[player.playerKey] : undefined;
    view = { ...state, combat: { ...state.combat, chosenCards: ownChoice && player ? { [player.playerKey]: ownChoice } : {} } };
  }
  if (state.phase !== "planning") return view;
  const visibleOrders = Object.fromEntries(
    Object.entries(state.orders).filter(([area]) => !!player && state.units[area]?.some((unit) => unit.playerKey === player.playerKey))
  );
  return { ...view, orders: visibleOrders };
}

export function getLegalOrderPlacements(state: GameState, playerId: string): LegalOrderPlacement[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || state.phase !== "planning" || state.pending?.playerKey !== player.playerKey) return [];
  return ownOccupiedAreas(state, player.playerKey).map((area) => ({ area, currentOrder: state.orders[area] }));
}

export function getLegalDisruptActions(state: GameState, playerId: string): LegalDisruptAction[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || state.phase !== "disrupt" || state.pending?.playerKey !== player.playerKey) return [];
  return legalDisruptActionsForPlayerKey(state, player.playerKey);
}

export function getLegalAdvanceActions(state: GameState, playerId: string): LegalAdvanceAction[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || state.phase !== "advance" || state.pending?.playerKey !== player.playerKey) return [];
  return legalAdvanceActionsForPlayerKey(state, player.playerKey);
}

export function getLegalGatherActions(state: GameState, playerId: string): LegalGatherAction[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || state.phase !== "gather" || state.pending?.playerKey !== player.playerKey) return [];
  return legalGatherActionsForPlayerKey(state, player.playerKey);
}

export function hasAnyLegalAction(state: GameState, playerKey: PlayerKey, phase: Phase): boolean {
  if (phase === "planning") return ownOccupiedAreas(state, playerKey).length > 0;
  if (phase === "disrupt") return legalDisruptActionsForPlayerKey(state, playerKey).some((action) => action.targets.length > 0);
  if (phase === "advance") return legalAdvanceActionsForPlayerKey(state, playerKey).some((action) => action.destinations.length > 0);
  if (phase === "gather") return legalGatherActionsForPlayerKey(state, playerKey).length > 0;
  return false;
}

function reduceEvent(state: GameState, event: Event): GameState {
  switch (event.type) {
    case "gameCreated":
      return createInitialState(event.gameId, event.seed);
    case "playerJoined":
      return { ...state, players: [...state.players, event.player], log: [...state.log, `${playerName(event.player.playerKey)} joined.`] };
    case "playerReadyChanged":
      return { ...state, players: state.players.map((player) => player.id === event.playerId ? { ...player, ready: event.ready } : player) };
    case "gameStarted":
      return setupBoard({ ...state, phase: "setup", tracks: reorderTracks(state, event.playerKeys) }, event.playerKeys);
    case "combatTestStarted": {
      const prepared = setupBoard({ ...state, phase: "advance", tracks: reorderTracks(state, event.playerKeys) }, event.playerKeys);
      const scenario = gameBundle.testScenario;
      if (!scenario) throw new Error("This bundle does not define a combat test scenario.");
      const units = Object.fromEntries(Object.keys(prepared.areas).map((id) => [id, []])) as Record<string, Unit[]>;
      units[scenario.attackerFrom] = [{ playerKey: event.attacker, type: "cavalry" }, { playerKey: event.attacker, type: "infantry" }];
      units[scenario.defenderArea] = [{ playerKey: event.defender, type: "infantry" }, { playerKey: event.defender, type: "cavalry" }];
      units[scenario.supportArea] = [{ playerKey: event.support, type: "infantry" }];
      return {
        ...prepared,
        phase: "advance",
        pending: { type: "advance", playerKey: event.attacker },
        units,
        orders: {
          [scenario.attackerFrom]: { kind: "advance", special: true },
          [scenario.defenderArea]: { kind: "defend", special: true },
          [scenario.supportArea]: { kind: "support", special: true }
        },
        control: {
          [scenario.attackerFrom]: event.attacker,
          [scenario.defenderArea]: event.defender,
          [scenario.supportArea]: event.support
        },
        combat: null,
        log: [...prepared.log, `Combat test ready: move from ${prepared.areas[scenario.attackerFrom].name} into ${prepared.areas[scenario.defenderArea].name}.`]
      };
    }
    case "ordersPlaced":
      return { ...state, orders: { ...state.orders, ...event.orders }, log: [...state.log, `${playerName(event.playerKey)} placed orders.`] };
    case "ordersRevealed":
      return { ...state, log: [...state.log, "Orders revealed."] };
    case "orderRemoved": {
      const nextOrders = { ...state.orders };
      delete nextOrders[event.area];
      return { ...state, orders: nextOrders };
    }
    case "ordersCleared":
      return { ...state, orders: {} };
    case "logMessage":
      return { ...state, log: [...state.log, event.message] };
    case "unitsMoved": {
      const movingCounts = countTypes(event.units);
      const fromUnits = [...(state.units[event.from] ?? [])];
      const remainingFrom = fromUnits.filter((unit) => {
        if (unit.playerKey !== event.playerKey) return true;
        const remaining = movingCounts[unit.type] ?? 0;
        if (remaining <= 0) return true;
        movingCounts[unit.type] = remaining - 1;
        return false;
      });
      return {
        ...state,
        units: { ...state.units, [event.from]: remainingFrom, [event.to]: [...(state.units[event.to] ?? []), ...event.units] },
        // A contested area keeps its controller until the combat resolves.
        control: hasEnemyUnits(state, event.to, event.playerKey) ? state.control : { ...state.control, [event.to]: event.playerKey },
        log: [...state.log, `${playerName(event.playerKey)} advanced to ${state.areas[event.to].name}.`]
      };
    }
    case "combatStarted":
      return { ...state, combat: event.combat, pending: { type: "combat", playerKey: event.combat.attacker }, log: [...state.log, `Combat began in ${state.areas[event.combat.area].name}.`] };
    case "combatCardChosen":
      return state.combat ? {
        ...state,
        combat: {
          ...state.combat,
          chosenCards: { ...state.combat.chosenCards, [event.playerKey]: event.cardId },
          committedPlayerKeys: [...state.combat.committedPlayerKeys, event.playerKey]
        }
      } : state;
    case "combatResolved": {
      const winnerUnits = (state.units[event.area] ?? []).filter((unit) => unit.playerKey === event.winner);
      const orders = { ...state.orders };
      if (event.winner === event.attacker) delete orders[event.area];
      return {
        ...state,
        orders,
        players: state.players.map((player) => {
          const cardId = state.combat?.chosenCards[player.playerKey];
          if (!cardId) return player;
          const used = [...player.usedCombatCards, cardId];
          // The whole hand returns once its last card has been played.
          return { ...player, usedCombatCards: player.hand.every((card) => used.includes(card)) ? [] : used };
        }),
        units: { ...state.units, [event.area]: winnerUnits },
        control: { ...state.control, [event.area]: event.winner },
        combat: state.combat ? { ...state.combat, status: "revealed", winner: event.winner, attackerStrength: event.attackerStrength, defenderStrength: event.defenderStrength } : null,
        log: [...state.log, `${playerName(event.winner)} won combat in ${state.areas[event.area].name} (${event.attackerStrength}-${event.defenderStrength}).`]
      };
    }
    case "combatEnded":
      return { ...state, combat: null, pending: null };
    case "resourceCollected":
      return {
        ...state,
        players: state.players.map((player) => player.playerKey === event.playerKey ? { ...player, resource: player.resource + event.amount } : player),
        log: [...state.log, `${playerName(event.playerKey)} collected ${event.amount} ${resourceName()}.`]
      };
    case "unitRecruited":
      return {
        ...state,
        players: state.players.map((player) => player.playerKey === event.playerKey ? { ...player, resource: player.resource - event.cost } : player),
        units: { ...state.units, [event.area]: [...(state.units[event.area] ?? []), { playerKey: event.playerKey, type: event.unit }] },
        log: [...state.log, `${playerName(event.playerKey)} recruited ${event.unit} in ${state.areas[event.area].name} for ${event.cost} ${resourceName()}.`]
      };
    case "resourceAdjusted":
      return {
        ...state,
        players: state.players.map((player) => player.playerKey === event.playerKey ? { ...player, resource: Math.max(0, player.resource + event.amount) } : player),
        log: [...state.log, `${playerName(event.playerKey)} ${event.amount > 0 ? "gained" : "lost"} ${Math.abs(event.amount)} ${resourceName()}: ${event.reason}.`]
      };
    case "capacityUpdated":
      return {
        ...state,
        tracks: { ...state.tracks, capacity: event.capacity },
        log: [...state.log, `${gameBundle.ui.features.capacity} recalculated from controlled areas.`]
      };
    case "phaseChanged":
      return { ...state, phase: event.phase, pending: event.pending };
    case "roundAdvanced":
      return { ...state, tracks: { ...state.tracks, round: event.round } };
    case "scoreUpdated":
      return {
        ...state,
        tracks: { ...state.tracks, score: event.score },
        winner: event.winner,
        phase: event.winner ? "complete" : state.phase,
        pending: event.winner ? null : state.pending,
        log: event.winner && !state.winner ? [...state.log, `${playerName(event.winner)} won the game.`] : state.log
      };
  }
}

function setupBoard(state: GameState, active: PlayerKey[]): GameState {
  const units = Object.fromEntries(Object.keys(state.areas).map((id) => [id, []])) as Record<string, Unit[]>;
  const control: Record<string, PlayerKey> = {};
  for (const playerKey of active) {
    for (const [area, areaUnits] of Object.entries(startingUnits[playerKey])) {
      units[area] = [...(units[area] ?? []), ...areaUnits];
      control[area] = playerKey;
    }
  }
  return { ...state, units, control, log: [...state.log, "Game started."] };
}

function validateOrders(state: GameState, playerKey: PlayerKey, orders: Record<string, Order>): void {
  const occupied = ownOccupiedAreas(state, playerKey);
  const orderAreas = Object.keys(orders);
  if (orderAreas.length !== occupied.length || !occupied.every((area) => orderAreas.includes(area))) {
    throw new Error("Place exactly one order in each area containing your units.");
  }
  if (Object.values(orders).some((order) => !orderKinds.includes(order.kind))) throw new Error("Unknown order.");
  const specialLimit = specialOrderLimit(state, playerKey);
  const specialOrders = Object.values(orders).filter((order) => order.special).length;
  if (specialOrders > specialLimit) throw new Error(`Special order limit exceeded. Limit is ${specialLimit}.`);
}

export function specialOrderLimit(state: GameState, playerKey: PlayerKey): number {
  const index = state.tracks.specialOrderOrder.indexOf(playerKey);
  if (index < 0) return 0;
  return index <= 1 ? 3 : index <= 3 ? 2 : 1;
}

/** Both sides of a battle before any combat card is played. */
function battleStrengths(state: GameState, moving: Unit[], order: Order | undefined, to: string, attacker: PlayerKey, defender: PlayerKey) {
  // Only a defend order helps the side standing its ground; its other orders are still waiting their turn.
  const targetOrder = state.orders[to];
  const defence = targetOrder?.kind === "defend" ? targetOrder : undefined;
  return {
    attacker: strength(state, moving, order, to, "attacker") + automaticSupportStrength(state, to, attacker, "attacker"),
    defender: strength(state, (state.units[to] ?? []).filter((unit) => unit.playerKey === defender), defence, to, "defender")
      + automaticSupportStrength(state, to, defender, "defender")
  };
}

/** What a march would meet, or null when nobody else holds the destination. Combat cards are not included. */
export function previewBattle(state: GameState, from: string, to: string, units: UnitType[]): { attacker: number; defender: number } | null {
  const attacker = state.units[from]?.[0]?.playerKey;
  const defender = state.units[to]?.find((unit) => unit.playerKey !== attacker)?.playerKey;
  if (!attacker || !defender) return null;
  return battleStrengths(state, units.map((type) => ({ playerKey: attacker, type })), state.orders[from], to, attacker, defender);
}

function strength(state: GameState, units: Unit[], order: Order | undefined, area: string, role: "attacker" | "defender"): number {
  return units.reduce((sum, unit) => sum + unitCombatStrength(state, unit, area, role), 0) + orderModifier(order);
}

function unitCombatStrength(state: GameState, unit: Unit, area: string, role: "attacker" | "defender"): number {
  if (unit.routed) return 0;
  if (unit.type !== "artillery") return unitStrength[unit.type];
  return role === "attacker" && state.areas[area]?.objective ? 4 : 0;
}

function automaticSupportStrength(state: GameState, embattledArea: string, playerKey: PlayerKey, side: "attacker" | "defender"): number {
  return getAdjacentAreas(state, embattledArea).reduce((total, area) => {
    const order = state.orders[area];
    const units = state.units[area] ?? [];
    if (!order || order.kind !== "support" || !units.some((unit) => unit.playerKey === playerKey)) return total;
    const supportedUnits = units.filter((unit) => unit.playerKey === playerKey && canSupportCombat(state, area, embattledArea, unit));
    if (supportedUnits.length === 0) return total;
    return total + strength(state, supportedUnits, order, embattledArea, side);
  }, 0);
}

function canSupportCombat(state: GameState, supportArea: string, embattledArea: string, unit: Unit): boolean {
  const fromArea = state.areas[supportArea];
  const toArea = state.areas[embattledArea];
  if (!fromArea || !toArea || !fromArea.adjacent.includes(embattledArea)) return false;
  if (unit.routed) return false;
  return unit.type === "fleet" || toArea.type === "land";
}

function compareCombat(state: GameState, attacker: PlayerKey, defender: PlayerKey, attackerStrength: number, defenderStrength: number): PlayerKey {
  if (attackerStrength > defenderStrength) return attacker;
  if (defenderStrength > attackerStrength) return defender;
  return state.tracks.combatOrder.indexOf(attacker) < state.tracks.combatOrder.indexOf(defender) ? attacker : defender;
}

/** Passing gives up all of the player's remaining orders of this kind for the round. */
function passActionPhase(state: GameState, playerId: string, phase: ActionPhase): Event[] {
  const player = requireCurrentAction(state, playerId, phase);
  const events: Event[] = areasWithOwnOrder(state, player.playerKey, phase).map((area) => ({ type: "orderRemoved", area }));
  events.push({ type: "logMessage", message: `${playerName(player.playerKey)} passed the ${phase} phase.` });
  return [...events, ...advanceActionEvents(reduceEvents(state, events), player.playerKey, phase)];
}

/** Players resolve one order at a time in turn order, looping until nobody has a legal order left. */
function advanceActionEvents(state: GameState, playerKey: PlayerKey, phase: ActionPhase): Event[] {
  const active = activePlayerKeys(state);
  const next = active.indexOf(playerKey) + 1;
  const actor = [...active.slice(next), ...active.slice(0, next)].find((candidate) => hasAnyLegalAction(state, candidate, phase));
  if (actor) return [{ type: "phaseChanged", phase, pending: { type: phase, playerKey: actor } }];
  return leaveActionPhaseEvents(state, phase);
}

function enterActionPhaseEvents(state: GameState, phase: ActionPhase): Event[] {
  const events: Event[] = [];
  for (const playerKey of activePlayerKeys(state)) {
    if (hasAnyLegalAction(state, playerKey, phase)) return [...events, { type: "phaseChanged", phase, pending: { type: phase, playerKey } }];
    events.push({ type: "logMessage", message: `${playerName(playerKey)} has no ${phase} orders; skipped.` });
  }
  return leaveActionPhaseEvents(state, phase);
}

function leaveActionPhaseEvents(state: GameState, phase: ActionPhase): Event[] {
  const next = phase === "disrupt" ? "advance" : phase === "advance" ? "gather" : "cleanup";
  return [
    { type: "logMessage", message: `No ${phase} orders remain; ${next} begins.` },
    ...(next === "cleanup" ? cleanupEvents(state) : enterActionPhaseEvents(state, next))
  ];
}

function cleanupEvents(state: GameState): Event[] {
  const round = state.tracks.round;
  const survivors = activePlayerKeys(state).filter((playerKey) => ownOccupiedAreas(state, playerKey).length > 0);
  const winner = findWinner(state) ?? (survivors.length === 1 ? survivors[0] : null);
  if (winner || round >= gameBundle.rules.maxRounds) {
    return [
      { type: "scoreUpdated", score: countScore(state, activePlayerKeys(state)), winner: winner ?? leadingPlayerKey(state) },
      { type: "phaseChanged", phase: "complete", pending: null }
    ];
  }
  return [
    { type: "roundAdvanced", round: round + 1 },
    { type: "capacityUpdated", capacity: countCapacity(state, activePlayerKeys(state)) },
    { type: "ordersCleared" },
    { type: "phaseChanged", phase: "planning", pending: nextPlanner(state) }
  ];
}

export function countScore(state: GameState, active: PlayerKey[]): Record<PlayerKey, number> {
  const score = { ...state.tracks.score };
  for (const playerKey of active) score[playerKey] = 0;
  for (const [area, playerKey] of Object.entries(state.control)) {
    if (active.includes(playerKey) && state.areas[area]?.objective) score[playerKey] += 1;
  }
  return score;
}

function countCapacity(state: GameState, active: PlayerKey[]): Record<PlayerKey, number> {
  const capacity = { ...state.tracks.capacity };
  for (const playerKey of active) capacity[playerKey] = 0;
  for (const [area, playerKey] of Object.entries(state.control)) {
    if (active.includes(playerKey)) capacity[playerKey] += state.areas[area]?.capacity ?? 0;
  }
  return capacity;
}

function findWinner(state: GameState): PlayerKey | null {
  const score = countScore(state, activePlayerKeys(state));
  return activePlayerKeys(state).find((playerKey) => score[playerKey] >= state.scoreTarget) ?? null;
}

function leadingPlayerKey(state: GameState): PlayerKey {
  return [...activePlayerKeys(state)].sort((a, b) => state.tracks.score[b] - state.tracks.score[a])[0];
}

/** The next player in turn order with units to command; eliminated players are passed over. */
function nextPlanner(state: GameState, after?: PlayerKey): PendingAction | null {
  const active = activePlayerKeys(state);
  const playerKey = active.slice(after ? active.indexOf(after) + 1 : 0).find((candidate) => ownOccupiedAreas(state, candidate).length > 0);
  return playerKey ? { type: "placeOrders", playerKey } : null;
}

function activePlayerKeys(state: GameState): PlayerKey[] {
  return state.tracks.turnOrder.filter((playerKey) => state.players.some((player) => player.playerKey === playerKey));
}

function ownOccupiedAreas(state: GameState, playerKey: PlayerKey): string[] {
  return Object.entries(state.units)
    .filter(([, units]) => units.some((unit) => unit.playerKey === playerKey))
    .map(([area]) => area);
}

function areasWithOwnOrder(state: GameState, playerKey: PlayerKey, orderKind: "disrupt" | "advance" | "gather"): string[] {
  return Object.entries(state.orders)
    .filter(([area, order]) => order.kind === orderKind && state.units[area]?.some((unit) => unit.playerKey === playerKey))
    .map(([area]) => area);
}

function legalDisruptActionsForPlayerKey(state: GameState, playerKey: PlayerKey): LegalDisruptAction[] {
  return areasWithOwnOrder(state, playerKey, "disrupt").map((from) => ({
    from,
    targets: getRemovableDisruptTargets(state, from, playerKey)
  }));
}

function legalAdvanceActionsForPlayerKey(state: GameState, playerKey: PlayerKey): LegalAdvanceAction[] {
  return areasWithOwnOrder(state, playerKey, "advance").map((from) => {
    const units = (state.units[from] ?? []).filter((unit) => unit.playerKey === playerKey).map((unit) => unit.type);
    const uniqueUnits = [...new Set(units)];
    const unitDestinations = Object.fromEntries(
      uniqueUnits.map((unitType) => [unitType, getAdjacentAreas(state, from).filter((to) => canMoveType(state, from, to, unitType))])
    ) as Partial<Record<UnitType, string[]>>;
    const destinations = [...new Set(Object.values(unitDestinations).flat())];
    return { from, units, destinations, unitDestinations };
  });
}

function legalGatherActionsForPlayerKey(state: GameState, playerKey: PlayerKey): LegalGatherAction[] {
  return areasWithOwnOrder(state, playerKey, "gather").map((area) => ({
    area,
    amount: gatherResourceAmount(state, area),
    recruits: legalRecruits(state, playerKey, area)
  }));
}

function legalRecruits(state: GameState, playerKey: PlayerKey, area: string): LegalGatherAction["recruits"] {
  const resource = state.players.find((player) => player.playerKey === playerKey)?.resource ?? 0;
  if (!state.areas[area]?.objective || state.areas[area].type !== "land") return [];
  return (Object.entries(gameBundle.rules.recruitCosts ?? {}) as Array<[RecruitableUnit, number]>)
    .filter(([unit, cost]) => {
      if (cost > resource) return false;
      const recruited = { ...state, units: { ...state.units, [area]: [...(state.units[area] ?? []), { playerKey, type: unit }] } };
      return respectsCapacityLimit(state, recruited, playerKey);
    })
    .map(([unit, cost]) => ({ unit, cost }));
}

function getRemovableDisruptTargets(state: GameState, from: string, playerKey: PlayerKey): string[] {
  const fromOrder = state.orders[from];
  return getAdjacentAreas(state, from).filter((area) => {
    const order = state.orders[area];
    return !!fromOrder && !!order && hasEnemyUnits(state, area, playerKey) && canDisruptArea(state, from, area) && canDisruptOrder(fromOrder, order);
  });
}

function getAdjacentAreas(state: GameState, area: string): string[] {
  return state.areas[area]?.adjacent ?? [];
}

function canMoveType(state: GameState, from: string, to: string, unitType: UnitType): boolean {
  const fromArea = state.areas[from];
  const toArea = state.areas[to];
  if (!fromArea || !toArea || !fromArea.adjacent.includes(to)) return false;
  return unitType === "fleet" ? toArea.type === "sea" : toArea.type === "land";
}

function normalizeAdvanceCommand(command: Extract<Command, { type: "advance" }>): AdvanceMove[] {
  return "moves" in command
    ? normalizeAdvanceMoves(command.moves)
    : normalizeAdvanceMoves([{ to: command.to, units: command.units }]);
}

function normalizeAdvanceMoves(moves: AdvanceMove[]): AdvanceMove[] {
  const byDestination = new Map<string, UnitType[]>();
  for (const move of moves) {
    if (move.units.length === 0) continue;
    byDestination.set(move.to, [...(byDestination.get(move.to) ?? []), ...move.units]);
  }
  return [...byDestination].map(([to, units]) => ({ to, units }));
}

function allocateAdvanceUnits(units: Unit[], moves: AdvanceMove[]): Array<{ to: string; units: Unit[] }> {
  const available = [...units];
  return moves.map((move) => ({
    to: move.to,
    units: consumeUnits(available, move.units)
  }));
}

function consumeUnits(available: Unit[], requested: UnitType[]): Unit[] {
  return requested.map((unitType) => {
    const index = available.findIndex((unit) => unit.type === unitType);
    if (index < 0) throw new Error("Requested units are not available.");
    const [unit] = available.splice(index, 1);
    return unit;
  });
}

function hasEnemyUnits(state: GameState, area: string, playerKey: PlayerKey): boolean {
  return (state.units[area] ?? []).some((unit) => unit.playerKey !== playerKey);
}

function canDisruptOrder(fromOrder: Order, targetOrder: Order): boolean {
  if (targetOrder.kind === "advance") return false;
  if (targetOrder.kind === "defend") return !!fromOrder.special;
  return true;
}

function canDisruptArea(state: GameState, from: string, target: string): boolean {
  const fromArea = state.areas[from];
  const targetArea = state.areas[target];
  if (!fromArea || !targetArea || !fromArea.adjacent.includes(target)) return false;
  return fromArea.type === "sea" || targetArea.type !== "sea";
}

function assertCanDisruptArea(state: GameState, from: string, target: string): void {
  if (!canDisruptArea(state, from, target)) throw new Error("Disrupt target is not reachable from this area.");
}

function assertCanMoveUnits(state: GameState, from: string, to: string, units: Unit[]): void {
  for (const unit of units) {
    if (unit.routed) throw new Error("Routed units cannot advance.");
    if (!canMoveType(state, from, to, unit.type)) throw new Error(`${title(unit.type)} cannot move to that area.`);
  }
}

function assertCapacityLimit(before: GameState, after: GameState, playerKey: PlayerKey): void {
  if (!respectsCapacityLimit(before, after, playerKey)) throw new Error(`That would exceed your army limit (${gameBundle.ui.features.capacity} ${after.tracks.capacity[playerKey] ?? 0}).`);
}

/** Losing capacity can leave a player over the limit; they may still act as long as the overrun does not grow. */
function respectsCapacityLimit(before: GameState, after: GameState, playerKey: PlayerKey): boolean {
  const overrun = capacityOverrun(after, playerKey);
  return overrun === 0 || overrun <= capacityOverrun(before, playerKey);
}

function capacityOverrun(state: GameState, playerKey: PlayerKey): number {
  const limits = capacityLimits[Math.min(state.tracks.capacity[playerKey] ?? 0, 6)] ?? capacityLimits[0];
  return Object.values(state.units)
    .map((units) => units.filter((unit) => unit.playerKey === playerKey).length)
    .sort((a, b) => b - a)
    .reduce((sum, size, index) => sum + Math.max(0, size - (limits[index] ?? 1)), 0);
}

function controllerForArea(state: GameState, area: string): PlayerKey | undefined {
  return state.units[area]?.[0]?.playerKey ?? state.control[area];
}

function gatherResourceAmount(state: GameState, area: string): number {
  return 1 + (state.areas[area]?.resourceSites ?? 0) + (state.orders[area]?.special ? 1 : 0);
}

function reorderTracks(state: GameState, active: PlayerKey[]) {
  return {
    ...state.tracks,
    turnOrder: playerKeys.filter((playerKey) => active.includes(playerKey)),
    combatOrder: playerKeys.filter((playerKey) => active.includes(playerKey)),
    specialOrderOrder: playerKeys.filter((playerKey) => active.includes(playerKey))
  };
}

function assertPhase(state: GameState, phase: Phase): void {
  if (state.phase !== phase) throw new Error(`Expected ${phase} phase, got ${state.phase}.`);
}

function requirePlayer(state: GameState, playerId: string) {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) throw new Error("Unknown player.");
  return player;
}

function requireCurrentAction(state: GameState, playerId: string, type: PendingAction["type"]) {
  const player = requirePlayer(state, playerId);
  if (state.pending?.type !== type || state.pending.playerKey !== player.playerKey) throw new Error("Not this player's action.");
  return player;
}

function assertOwnOccupiedArea(state: GameState, playerKey: PlayerKey, area: string): void {
  if (!state.units[area]?.some((unit) => unit.playerKey === playerKey)) throw new Error("You have no units in that area.");
}

function assertAdjacent(state: GameState, from: string, to: string): void {
  if (!state.areas[from]?.adjacent.includes(to)) throw new Error("Areas are not adjacent.");
}

function takeUnits(units: Unit[], playerKey: PlayerKey, requested: UnitType[]): Unit[] {
  const counts = countTypes(requested.map((type) => ({ playerKey, type })));
  const result: Unit[] = [];
  for (const unit of units) {
    if (unit.playerKey !== playerKey) continue;
    const remaining = counts[unit.type] ?? 0;
    if (remaining > 0) {
      counts[unit.type] = remaining - 1;
      result.push(unit);
    }
  }
  if (result.length !== requested.length) throw new Error("Requested units are not available.");
  return result;
}

function countTypes(units: Pick<Unit, "type">[]): Partial<Record<UnitType, number>> {
  return units.reduce<Partial<Record<UnitType, number>>>((counts, unit) => {
    counts[unit.type] = (counts[unit.type] ?? 0) + 1;
    return counts;
  }, {});
}

function initialCombatCards(playerKey: PlayerKey): string[] {
  return combatCardsFor(playerKey).map((card) => card.id);
}

function combatCardStrength(cardId?: string): number {
  return cardId ? combatCardsById[cardId]?.strength ?? 0 : 0;
}

function playerName(playerKey: PlayerKey): string {
  return playerTheme[playerKey]?.label ?? playerKey;
}

function resourceName(): string {
  return gameBundle.ui.features.resource.toLowerCase();
}

function title(value: string): string {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function cryptoSafeSeed(): string {
  return Math.random().toString(36).slice(2);
}
