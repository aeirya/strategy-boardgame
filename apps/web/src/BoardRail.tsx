import { gameBundle, getLegalGatherActions, getLegalOrderPlacements, specialOrderLimit, type Command, type GameState, type Order, type OrderKind } from "@tabletop/rules";
import { useEffect, useState, type PointerEvent as ReactPointerEvent } from "react";
import { fixedOrders } from "./gameMode";
import { HudIcon, type HudIconName } from "./hudIcons";
import { UnitIcon } from "./icons";
import { advanceDraftsToCommand, currentAdvanceMoves, getOwnOccupiedAreas, isAdvanceInteraction, isUnitAssignedToAdvance, isUnitSelected, toggleSelectedUnit, type InteractionMode } from "./interaction";
import { orderLabel, unitLabel } from "./labels";
import { orderFace, orderSlot } from "./useTokenHandling";
import { orderEffects } from "./KeyPanel";
import { countOrder, orderFamilies, ordersEqual, type OrderVariant } from "./planningOrders";
import { isMuted, playSound, setMuted } from "./sound";

type BoardRailProps = {
  interaction: InteractionMode;
  localOrders: Record<string, Order>;
  state: GameState;
  playerId: string;
  selectedOrder: Order | null;
  warning: string;
  canUndo: boolean;
  canRedo: boolean;
  /** Where the carried piece may go, and what it is over. */
  carryLegal?: string[];
  carryOver: string;
  onInteraction: (mode: InteractionMode) => void;
  onSelectOrder: (order: Order | null) => void;
  onLiftOrder: (event: ReactPointerEvent, order: Order) => void;
  onSubmit: (command: Command) => void;
  onSubmitLocalOrders: () => void;
  onClearLocalOrders: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSuggestOrders: () => void;
  onAutoplay: () => void;
};

/** The wooden rail along the board: the player's tokens, the current choices, and the seal that ends a step. */
export function BoardRail(props: BoardRailProps) {
  const { interaction, localOrders, state, playerId, warning, onSubmit } = props;
  const me = state.players.find((player) => player.id === playerId);
  const acting = !state.combat && !state.winner && !!me && me.playerKey === state.pending?.playerKey;
  const planning = acting && state.phase === "planning";
  const canReveal = state.phase === "reveal" && !!me && !state.winner;
  const [muted, setMutedState] = useState(isMuted);
  const fixed = planning && !!fixedOrders(state, playerId);

  return (
    <section className="board-rail" aria-label="Your tokens and turn">
      <div className="rail-body" data-tray>
        <p className={`rail-hint ${warning ? "warning" : ""}`} aria-live="polite" role={warning ? "alert" : undefined}>
          {warning || railHint(state, playerId, interaction, localOrders)}
        </p>

        {planning && !fixed && <OrderWells {...props} />}
        {acting && state.phase === "advance" && <MarchPieces {...props} />}
        {acting && state.phase === "gather" && <GatherPieces {...props} />}

        <div className="rail-tools">
          {planning && !fixed && (
            <>
              <ToolButton icon="wand" label="Suggest orders" onClick={props.onSuggestOrders} />
              <ToolButton icon="undo" label="Undo" disabled={!props.canUndo} onClick={props.onUndo} />
              <ToolButton icon="redo" label="Redo" disabled={!props.canRedo} onClick={props.onRedo} />
              <ToolButton icon="clear" label="Clear all orders" disabled={Object.keys(localOrders).length === 0} onClick={props.onClearLocalOrders} />
            </>
          )}
          {acting && isAdvanceInteraction(interaction) && <ToolButton icon="cancel" label="Cancel march" onClick={() => props.onInteraction({ type: "selectingAdvanceSource" })} />}
          {(acting || canReveal) && <ToolButton icon="play" label="Auto-play this step (Space)" onClick={props.onAutoplay} />}
          <ToolButton icon={muted ? "mute" : "sound"} label={muted ? "Sound off" : "Sound on"} onClick={() => { setMuted(!muted); setMutedState(!muted); }} />
        </div>
      </div>

      <TurnSeal {...props} acting={acting} canReveal={canReveal} onSubmit={onSubmit} />
    </section>
  );
}

function TurnSeal({ acting, canReveal, interaction, localOrders, state, playerId, onSubmit, onSubmitLocalOrders }: BoardRailProps & { acting: boolean; canReveal: boolean }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => setArmed(false), [state.phase, state.pending?.playerKey, state.log.length, interaction.type]);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  function stamp(action: () => void) {
    playSound("seal");
    action();
  }

  let label = "Waiting";
  let icon: HudIconName = "round";
  let count = "";
  let ready = false;
  let press: (() => void) | undefined;

  if (canReveal) {
    label = "Reveal all orders";
    icon = "eye";
    ready = true;
    press = () => stamp(() => onSubmit({ type: "revealOrders", playerId }));
  } else if (acting && state.phase === "planning") {
    const required = getOwnOccupiedAreas(state, playerId);
    const placed = required.filter((area) => localOrders[area]).length;
    label = `Seal orders, ${placed} of ${required.length} placed`;
    icon = "check";
    count = `${placed}/${required.length}`;
    ready = placed === required.length;
    if (ready) press = () => stamp(onSubmitLocalOrders);
  } else if (acting && isAdvanceInteraction(interaction) && currentAdvanceMoves(interaction, interaction.from).length > 0) {
    const moves = currentAdvanceMoves(interaction, interaction.from);
    label = "March: seal the move";
    icon = "march";
    ready = true;
    press = () => stamp(() => onSubmit(advanceDraftsToCommand(playerId, interaction.from, moves)));
  } else if (acting) {
    // Passing gives up every remaining order of this kind, so it takes two presses.
    const skip = state.phase === "disrupt" ? "skipDisrupt" : state.phase === "advance" ? "skipAdvance" : "skipGather";
    const kind = orderLabel(state.pending!.type as OrderKind).toLowerCase();
    label = armed ? `Press again to drop your ${kind} orders` : `Pass, dropping your ${kind} orders`;
    icon = armed ? "question" : "skip";
    ready = armed;
    press = armed ? () => stamp(() => onSubmit({ type: skip, playerId })) : () => setArmed(true);
  }

  return (
    <button className={`turn-seal ${ready ? "ready" : ""} ${armed ? "armed" : ""}`} aria-label={label} title={label} disabled={!press} onClick={press}>
      <HudIcon name={icon} />
      {count && <small>{count}</small>}
    </button>
  );
}

function ToolButton({ icon, label, disabled, onClick }: { icon: HudIconName; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <HudIcon name={icon} />
    </button>
  );
}

/** One two-sided token per order: double-click or right-click turns it over. */
function OrderWells({ localOrders, state, playerId, selectedOrder, onSelectOrder, onLiftOrder, carryLegal, carryOver }: BoardRailProps) {
  const me = state.players.find((player) => player.id === playerId)!;
  const limit = specialOrderLimit(state, me.playerKey);
  const usedSpecial = Object.values(localOrders).filter((order) => order.special).length;
  const [flipped, setFlipped] = useState<Partial<Record<OrderKind, boolean>>>({});

  const remainingOf = (variant: OrderVariant) => Math.max(0, variant.count - countOrder(localOrders, variant.order));
  const usable = (variant: OrderVariant) => remainingOf(variant) > 0 && (!variant.order.special || usedSpecial < limit);

  function well(family: (typeof orderFamilies)[number]) {
    const [plain, special] = family.variants;
    const chosen = selectedOrder?.kind === family.kind ? !!selectedOrder.special : !!flipped[family.kind];
    let variant = (chosen && special) || plain;
    const other = variant === plain ? special : plain;
    // A side with nothing left turns itself over.
    if (!usable(variant) && other && usable(other)) variant = other;
    const { order } = variant;
    const remaining = remainingOf(variant);
    const selected = ordersEqual(selectedOrder, order);
    const name = `${order.special ? "Special " : ""}${orderLabel(order.kind)}${variant.modifier ? ` ${variant.modifier}` : ""}`;
    const help = `${name}, ${orderEffects[order.kind]}: ${remaining} left${special ? ". Double-click or right-click to flip." : ""}`;

    function flip() {
      const next = variant === plain ? special : plain;
      if (!next || !usable(next)) {
        playSound("refuse");
        return;
      }
      playSound("lift");
      setFlipped((current) => ({ ...current, [family.kind]: !!next.order.special }));
      onSelectOrder(next.order);
    }

    return (
      <button
        key={family.kind}
        className={`order-well ${selected ? "selected" : ""} ${order.special ? "special" : ""} ${special ? "two-sided" : ""} ${carryLegal?.includes(orderSlot(order)) ? "drop-slot" : ""} ${carryOver === orderSlot(order) ? "drop-target" : ""}`}
        disabled={!family.variants.some(usable) && !selected}
        aria-pressed={selected}
        aria-label={help}
        title={help}
        data-area={orderSlot(order)}
        onPointerDown={(event) => onLiftOrder(event, order)}
        onClick={() => onSelectOrder(selected ? null : order)}
        onDoubleClick={flip}
        onContextMenu={(event) => { event.preventDefault(); flip(); }}
      >
        <svg key={order.special ? "special" : "plain"} viewBox="-28 -28 56 56" aria-hidden="true">{orderFace(order)}</svg>
        {variant.modifier && <b>{variant.modifier}</b>}
        <i>{remaining}</i>
      </button>
    );
  }

  return (
    <div className="order-wells">
      {orderFamilies.map(well)}
      {limit > 0 && (
        <span className="special-stars" role="img" aria-label={`${usedSpecial} of ${limit} special orders used`} title={`Special orders: ${usedSpecial} of ${limit} used`}>
          {Array.from({ length: limit }, (_, index) => <i key={index} className={index < usedSpecial ? "used" : ""}>★</i>)}
        </span>
      )}
    </div>
  );
}

/** The units of the chosen territory, for splitting a march without dragging. */
function MarchPieces({ interaction, state, onInteraction }: BoardRailProps) {
  if (!isAdvanceInteraction(interaction)) return null;
  const from = interaction.from;
  const units = (state.units[from] ?? []).filter((unit) => unit.playerKey === state.pending?.playerKey);
  return (
    <div className="rail-choices">
      {units.map((unit, index) => {
        const selected = isUnitSelected(interaction.selectedUnits, unit.type, index);
        const assigned = isUnitAssignedToAdvance(interaction, from, unit.type, index);
        return (
          <button key={`${unit.type}-${index}`} className={`piece-choice ${selected ? "selected" : ""}`} aria-pressed={selected} disabled={assigned} aria-label={unitLabel(unit.type)} title={unitLabel(unit.type)} onClick={() => onInteraction(toggleSelectedUnit(interaction, unit.type, index))}>
            <svg viewBox="-16 -16 32 32" aria-hidden="true"><UnitIcon type={unit.type} /></svg>
          </button>
        );
      })}
      {interaction.moves.map((move, index) => (
        <span key={`${move.to}-${index}`} className="march-note sr-only">{move.units.map((unit) => unitLabel(unit.type)).join(", ")} → {state.areas[move.to].name}</span>
      ))}
    </div>
  );
}

function GatherPieces({ interaction, state, playerId, carryLegal, carryOver, onInteraction, onSubmit }: BoardRailProps) {
  const actions = getLegalGatherActions(state, playerId);
  const areaId = interaction.type === "selectingGather" ? interaction.areaId : undefined;
  const action = actions.find((candidate) => candidate.area === areaId) ?? (actions.length === 1 ? actions[0] : undefined);
  const resource = gameBundle.ui.features.resource.toLowerCase();
  const slot = (id: string) => `${carryLegal?.includes(id) ? "drop-slot" : ""} ${carryOver === id ? "drop-target" : ""}`;
  const act = (command: Command) => {
    playSound("drop");
    onSubmit(command);
  };
  return (
    <div className="rail-choices">
      {!action && actions.map(({ area }) => (
        <button key={area} className="piece-choice" onClick={() => onInteraction({ type: "selectingGather", areaId: area })}>{state.areas[area].name}</button>
      ))}
      {action && (
        <>
          <span className="march-note sr-only">{state.areas[action.area].name}</span>
          <button className={`piece-choice coin ${slot("slot:collect")}`} data-area="slot:collect" aria-label={`Collect ${action.amount} ${resource}`} title={`Collect ${action.amount} ${resource}`} onClick={() => act({ type: "gather", playerId, area: action.area })}>
            <HudIcon name="coin" />+{action.amount}
          </button>
          {action.recruits.map(({ unit, cost }) => (
            <button key={unit} className={`piece-choice ${slot(`slot:recruit:${unit}`)}`} data-area={`slot:recruit:${unit}`} aria-label={`Recruit ${unitLabel(unit).toLowerCase()} for ${cost} ${resource}`} title={`Recruit ${unitLabel(unit).toLowerCase()} for ${cost} ${resource}`} onClick={() => act({ type: "gather", playerId, area: action.area, recruit: unit })}>
              <svg viewBox="-16 -16 32 32" aria-hidden="true"><UnitIcon type={unit} /></svg>
              <HudIcon name="coin" />{cost}
            </button>
          ))}
        </>
      )}
    </div>
  );
}

function railHint(state: GameState, playerId: string, interaction: InteractionMode, localOrders: Record<string, Order>): string {
  const playerKey = state.players.find((player) => player.id === playerId)?.playerKey;
  if (state.combat) {
    const fighting = playerKey === state.combat.attacker || playerKey === state.combat.defender;
    if (!fighting) return `Battle for ${state.areas[state.combat.area].name} between two rivals.`;
    return state.combat.status === "revealed" ? "The battle is settled." : `Choose a ${gameBundle.ui.combatCardLabel.toLowerCase()}.`;
  }
  if (state.winner) return "The game is over.";
  if (state.phase === "reveal") return "All orders are down. Reveal them.";
  if (!state.pending) return "Waiting for the next step.";
  if (state.pending.playerKey !== playerKey) return "Another player is at the board.";
  if (state.phase === "planning") {
    if (fixedOrders(state, playerId)) return "The opening orders are set. Seal to begin.";
    const missing = getLegalOrderPlacements(state, playerId).filter((placement) => !localOrders[placement.area]).length;
    return missing > 0 ? `${missing} to go. Drag a token to a territory, or drag a unit: onto a neighbour to march or support, onto a token for that order.` : "Every territory has a token. Drag to change them, or press the seal.";
  }
  if (state.phase === "disrupt") {
    if (interaction.type === "selectingDisruptTarget") return "Set it on an enemy token to break it.";
    return "Drag your disrupt token onto a neighbouring enemy token.";
  }
  if (state.phase === "advance") {
    if (!isAdvanceInteraction(interaction)) return "Drag a unit to march, or tap a territory to move its whole army.";
    if (interaction.moves.length > 0 && interaction.selectedUnits.length === 0) return "Press March to seal, or keep moving units.";
    return interaction.selectedUnits.length > 0 ? "Drag to a lit territory, or tap one." : "Drag a unit to march, or tap a territory to move its whole army.";
  }
  return "Press the coin or a unit to recruit, or drag one of your pieces onto it.";
}
