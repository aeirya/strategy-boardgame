import { getLegalAdvanceActions, getLegalDisruptActions, getLegalGatherActions, getLegalOrderPlacements, playerTheme, previewBattle, specialOrderLimit, type Command, type GameState, type Order, type Unit } from "@tabletop/rules";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { Lift } from "./carry";
import { OrderIcon, UnitIcon } from "./icons";
import type { MapPoint } from "./visualMap";
import { fixedOrders } from "./gameMode";
import { availableOrder, orderFamilies, orderKindForUnitDrag } from "./planningOrders";
import { currentAdvanceMoves, currentAdvanceSelections, getLegalAdvanceDestinationsForDraft, isAdvanceInteraction, type InteractionMode } from "./interaction";

/** Where a unit is drawn: its territory, its tile, and the tiles of others like it there. */
export type UnitSpot = { areaId: string; at: MapPoint; peers: MapPoint[] };

type TokenHandling = {
  lift: Lift;
  state: GameState | null;
  playerId: string;
  interaction: InteractionMode;
  localOrders: Record<string, Order>;
  setInteraction: (mode: InteractionMode) => void;
  placeOrder: (areaId: string, order: Order, tile?: MapPoint) => void;
  moveOrder: (from: string, to: string, tile?: MapPoint) => void;
  /** Remembers the tiles chosen for one kind of unit in a territory. */
  arrangeUnits: (areaId: string, unit: Unit, tiles: (current: MapPoint[]) => MapPoint[]) => void;
  removeOrder: (areaId: string) => void;
  /** Remembers the tile an order token was slid to; it changes nothing in the game. */
  settleOrder: (areaId: string, tile?: MapPoint) => void;
  submit: (command: Command) => void;
  /** Sets the order a unit drag asked for on the unit's territory. */
  orderByDrag: (areaId: string, order: Order) => void;
  reject: (message: string) => void;
};

/** What happens when each kind of token is picked up and set down. */
export function useTokenHandling({ lift, state, playerId, interaction, localOrders, setInteraction, placeOrder, moveOrder, removeOrder, settleOrder, arrangeUnits, submit, orderByDrag, reject }: TokenHandling) {
  const me = state?.players.find((player) => player.id === playerId);
  const planningAreas = () => state ? getLegalOrderPlacements(state, playerId).map((placement) => placement.area) : [];

  /** A fresh order taken from the tray. */
  function liftTrayOrder(event: ReactPointerEvent, order: Order) {
    lift(event, {
      face: orderFace(order),
      legal: planningAreas(),
      onDrop: (areaId, _where, tile) => { if (areaId) placeOrder(areaId, order, tile); }
    });
  }

  /** An order already on the board: a draft during planning, or a disrupt order being used. */
  function liftBoardOrder(event: ReactPointerEvent, areaId: string) {
    if (!state || !me) return;
    if (state.phase === "planning") {
      const order = localOrders[areaId];
      if (!order) return;
      lift(event, {
        face: orderFace(order),
        legal: planningAreas(),
        onDrop: (to, _where, tile) => {
          if (!to) removeOrder(areaId);
          else moveOrder(areaId, to, tile);
        }
      });
      return;
    }
    const action = getLegalDisruptActions(state, playerId).find((candidate) => candidate.from === areaId);
    if (!action) {
      lift(event, {
        face: orderFace(state.orders[areaId]),
        legal: [areaId],
        onDrop: (to, _where, tile) => { if (to) settleOrder(areaId, tile); }
      });
      return;
    }
    lift(event, {
      face: orderFace(state.orders[areaId]),
      legal: [areaId, ...action.targets],
      note: (to) => to === areaId ? undefined : { kind: "disrupt" },
      onLift: () => setInteraction({ type: "selectingDisruptTarget", from: areaId }),
      onDrop: (target, _where, tile) => {
        setInteraction({ type: "selectingDisruptSource" });
        if (target === areaId) settleOrder(areaId, tile);
        else if (target) submit({ type: "disrupt", playerId, from: areaId, target });
      }
    });
  }

  /**
   * A unit on the board. `from` is its home territory and `index` its place there,
   * also for a unit already drafted to march, which can be set down elsewhere or taken home.
   */
  function liftUnit(event: ReactPointerEvent, from: string, unit: Unit, index: number, spot: UnitSpot) {
    if (!state || !me || unit.playerKey !== me.playerKey) return;
    const marching = state.phase === "advance" && getLegalAdvanceActions(state, playerId).some((action) => action.from === from);
    /** Moves this unit's tile within the territory it stands in. */
    const settle = (tile?: MapPoint) => {
      if (tile) arrangeUnits(spot.areaId, unit, () => [tile, ...spot.peers.filter((peer) => peer !== spot.at)]);
    };
    if (state.phase === "planning" && !fixedOrders(state, playerId) && planningAreas().includes(spot.areaId)) {
      // Three ways in: onto a neighbour, onto a token in the rail, or elsewhere at home to rearrange.
      const targets = state.areas[spot.areaId].adjacent.filter((to) => orderKindForUnitDrag(state, unit, spot.areaId, to));
      const slots = orderFamilies.flatMap((family) => family.variants.map((variant) => orderSlot(variant.order)));
      lift(event, {
        face: unitFace(unit, 1),
        color: playerTheme[unit.playerKey].color,
        legal: [spot.areaId, ...targets, ...slots],
        note: (to) => {
          const kind = to === spot.areaId ? null : orderKindForUnitDrag(state, unit, spot.areaId, to);
          if (!kind) return undefined;
          const side = availableOrder(localOrders, { kind }, specialOrderLimit(state, unit.playerKey), spot.areaId);
          return side ?? { kind, missing: true };
        },
        onDrop: (to, _where, tile) => {
          if (!to) return;
          if (to === spot.areaId) return settle(tile);
          const slot = orderFromSlot(to);
          const kind = slot ? null : orderKindForUnitDrag(state, unit, spot.areaId, to);
          const order = slot ?? (kind && { kind });
          if (order) orderByDrag(spot.areaId, order);
        }
      });
      return;
    }
    // In the disrupt step the unit can deliver its territory's token itself.
    const disrupt = state.phase === "disrupt" ? getLegalDisruptActions(state, playerId).find((action) => action.from === spot.areaId) : undefined;
    if (disrupt) {
      lift(event, {
        face: orderFace(state.orders[spot.areaId]),
        legal: disrupt.targets,
        note: () => ({ kind: "disrupt" }),
        onLift: () => setInteraction({ type: "selectingDisruptTarget", from: spot.areaId }),
        onDrop: (target) => {
          setInteraction({ type: "selectingDisruptSource" });
          if (target) submit({ type: "disrupt", playerId, from: spot.areaId, target });
        }
      });
      return;
    }
    // In the gather step a unit can be carried to the coin, or to the kind of unit to raise.
    const gather = state.phase === "gather" ? getLegalGatherActions(state, playerId).find((action) => action.area === spot.areaId) : undefined;
    if (gather) {
      const slots = ["slot:collect", ...gather.recruits.map(({ unit: kind }) => `slot:recruit:${kind}`)];
      lift(event, {
        face: unitFace(unit, 1),
        color: playerTheme[unit.playerKey].color,
        legal: [spot.areaId, ...slots],
        onLift: () => setInteraction({ type: "selectingGather", areaId: spot.areaId }),
        onDrop: (to, _where, tile) => {
          if (to === spot.areaId) return settle(tile);
          const recruit = gather.recruits.find(({ unit: kind }) => to === `slot:recruit:${kind}`)?.unit;
          if (to === "slot:collect" || recruit) submit({ type: "gather", playerId, area: spot.areaId, ...(recruit && { recruit }) });
        }
      });
      return;
    }
    if (!marching) {
      lift(event, {
        face: unitFace(unit, 1),
        color: playerTheme[unit.playerKey].color,
        legal: [spot.areaId],
        onDrop: (to, _where, tile) => { if (to) settle(tile); }
      });
      return;
    }
    if (isAdvanceInteraction(interaction) && interaction.from !== from && interaction.moves.length > 0) {
      reject(`Seal or cancel the march from ${state.areas[interaction.from].name} first.`);
      return;
    }

    const selected = currentAdvanceSelections(interaction, from);
    const together = selected.length > 1 && selected.some((entry) => entry.index === index);
    const carried = together ? selected : [{ type: unit.type, index }];
    const moves = currentAdvanceMoves(interaction, from)
      .map((move) => ({ to: move.to, units: move.units.filter((entry) => !carried.some((other) => other.index === entry.index)) }))
      .filter((move) => move.units.length > 0);
    const draft = { type: "selectingUnits" as const, from, selectedUnits: carried, moves };
    const legal = getLegalAdvanceDestinationsForDraft(state, playerId, draft);

    lift(event, {
      face: unitFace(unit, carried.length),
      color: playerTheme[unit.playerKey].color,
      legal: [...new Set([...legal, from, spot.areaId])],
      onLift: () => setInteraction(draft),
      note: (to) => {
        if (to === from) return undefined;
        const already = moves.find((move) => move.to === to)?.units ?? [];
        const odds = previewBattle(state, from, to, [...already, ...carried].map((entry) => entry.type));
        return { kind: "advance", detail: odds && `${odds.attacker} : ${odds.defender}` || undefined };
      },
      onDrop: (to, where, tile) => {
        if (where !== "area") {
          setInteraction({ type: "selectingUnits", from, selectedUnits: [], moves: currentAdvanceMoves(interaction, from) });
          return;
        }
        if (to === spot.areaId) settle(tile);
        else if (tile) arrangeUnits(to, unit, (current) => [tile, ...current]);
        if (to === from) {
          setInteraction({ type: "selectingUnits", from, selectedUnits: [], moves });
          return;
        }
        const existing = moves.find((move) => move.to === to);
        const next = existing
          ? moves.map((move) => move === existing ? { to, units: [...move.units, ...carried] } : move)
          : [...moves, { to, units: carried }];
        setInteraction({ type: "selectingUnits", from, selectedUnits: [], moves: next });
      }
    });
  }

  return { liftTrayOrder, liftBoardOrder, liftUnit };
}

/** The rail tokens double as places to drop a unit; they are named like territories so the drag can find them. */
export const orderSlot = (order: Order) => `slot:${order.kind}${order.special ? ":special" : ""}`;

function orderFromSlot(id: string): Order | null {
  const [prefix, kind, special] = id.split(":");
  if (prefix !== "slot") return null;
  return { kind: kind as Order["kind"], ...(special && { special: true }) };
}

export function orderFace(order: Order) {
  return (
    <g className={`token-face order-face ${order.kind} ${order.special ? "special" : ""}`}>
      <circle className="token-body" r="24" />
      <g className="order-icon"><OrderIcon kind={order.kind} special={order.special} /></g>
    </g>
  );
}

function unitFace(unit: Unit, count: number) {
  return (
    <g className="token-face unit-face">
      <circle className="token-body" r="20" />
      <g className="unit-icon"><UnitIcon type={unit.type} /></g>
      {count > 1 && (
        <g className="token-count" transform="translate(17 17)">
          <circle r="10" />
          <text y="4">{count}</text>
        </g>
      )}
    </g>
  );
}
