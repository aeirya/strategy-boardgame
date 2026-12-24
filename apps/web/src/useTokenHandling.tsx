import { getLegalAdvanceActions, getLegalDisruptActions, getLegalOrderPlacements, playerTheme, type Command, type GameState, type Order, type Unit } from "@tabletop/rules";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { Lift } from "./carry";
import { OrderIcon, UnitIcon } from "./icons";
import type { MapPoint } from "./visualMap";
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
  submit: (command: Command) => void;
  reject: (message: string) => void;
};

/** What happens when each kind of token is picked up and set down. */
export function useTokenHandling({ lift, state, playerId, interaction, localOrders, setInteraction, placeOrder, moveOrder, removeOrder, arrangeUnits, submit, reject }: TokenHandling) {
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
    if (!action) return;
    lift(event, {
      face: orderFace(state.orders[areaId]),
      legal: action.targets,
      onLift: () => setInteraction({ type: "selectingDisruptTarget", from: areaId }),
      onDrop: (target) => {
        setInteraction({ type: "selectingDisruptSource" });
        if (target) submit({ type: "disrupt", playerId, from: areaId, target });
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
