import { getLegalGatherActions, getLegalOrderPlacements, combatCardsById, playerTheme, gameBundle, type Area, type Command, type GameState, type Order, type OrderKind, type Unit } from "@tabletop/rules";
import type { CSSProperties } from "react";
import { fixedOrders } from "./gameMode";
import { IconDesignPaths, UnitIcon, getBoardIconDesign } from "./icons";
import { advanceDraftsToCommand, currentAdvanceMoves, getOwnOccupiedAreas, isAdvanceInteraction, isUnitAssignedToAdvance, isUnitSelected, toggleSelectedUnit, type InteractionMode } from "./interaction";
import { orderLabel, phaseLabel, unitLabel } from "./labels";

function UnitStack({ units }: { units: Unit[] }) {
  if (units.length === 0) return <span className="empty-area">Unoccupied</span>;
  return (
    <span className="unit-stack">
      {units.map((unit, index) => (
        <span key={`${unit.playerKey}-${unit.type}-${index}`} className="unit" style={{ "--playerKey": playerTheme[unit.playerKey].color } as CSSProperties}>
          <span>{playerTheme[unit.playerKey].sigil}</span>
          {unitLabel(unit.type)}
        </span>
      ))}
    </span>
  );
}

export function InfluenceBoard({ compact, state }: { compact?: boolean; state: GameState }) {
  const active = new Set(state.players.map((player) => player.playerKey));
  const tracks = [
    {
      id: "turnOrder",
      label: gameBundle.ui.tracks.turnOrder,
      note: "Turn order",
      playerKeys: state.tracks.turnOrder,
      icon: "initiative"
    },
    {
      id: "combatOrder",
      label: gameBundle.ui.tracks.combatOrder,
      note: "Combat ties",
      playerKeys: state.tracks.combatOrder,
      icon: "combat"
    },
    {
      id: "specialOrderOrder",
      label: gameBundle.ui.tracks.specialOrderOrder,
      note: "Special orders",
      playerKeys: state.tracks.specialOrderOrder,
      icon: "orders"
    }
  ] as const;

  const content = (
    <div className="influence-table">
      {tracks.map((track) => (
        <div key={track.id} className="influence-row">
          <div className="influence-track-label">
            <span className="influence-track-icon" aria-hidden="true">
              <InfluenceIcon kind={track.icon} />
            </span>
            <span>
              <strong>{track.label}</strong>
              <small>{track.note}</small>
            </span>
          </div>
          <div className="influence-slots">
            {track.playerKeys.map((playerKey, index) => (
              <span
                key={playerKey}
                className={`influence-token ${active.has(playerKey) ? "active" : "inactive"} ${index === 0 ? "leader" : ""}`}
                style={{ "--playerKey": playerTheme[playerKey].color } as CSSProperties}
                title={`${index + 1}. ${playerTheme[playerKey].label} - ${track.label}`}
              >
                <b>{playerTheme[playerKey].sigil}</b>
                <em>{index + 1}</em>
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  if (compact) {
    return (
      <details className="panel compact-panel influence-board compact-side-panel">
        <summary className="panel-heading influence-heading">
          <p className="eyebrow">Order of play</p>
          <h2>Priority Tracks</h2>
        </summary>
        {content}
      </details>
    );
  }

  return (
    <section className="panel influence-board" aria-label="Influence board">
      <div className="panel-heading influence-heading">
        <p className="eyebrow">Order of play</p>
        <h2>Priority Tracks</h2>
      </div>
      {content}
    </section>
  );
}

function InfluenceIcon({ kind }: { kind: "initiative" | "combat" | "orders" }) {
  return (
    <svg viewBox="-16 -16 32 32" aria-hidden="true">
      <IconDesignPaths design={getBoardIconDesign(kind)} />
    </svg>
  );
}

export function PlayerPanel({ compact, state, me }: { compact?: boolean; state: GameState; me?: GameState["players"][number] }) {
  const content = (
    <div className="playerKey-list">
      {state.players.map((player) => (
        <div key={player.id} className="playerKey-row" style={{ "--playerKey": playerTheme[player.playerKey].color } as CSSProperties}>
          <span className="sigil">{playerTheme[player.playerKey].sigil}</span>
          <div>
            <strong>{playerTheme[player.playerKey].label}</strong>
            <span>{player.name}{state.phase === "lobby" ? ` · ${player.ready ? "ready" : "not ready"}` : ` · ${player.resource} ${gameBundle.ui.features.resource.toLowerCase()}`}</span>
          </div>
          {state.phase !== "lobby" && <b>{state.tracks.score[player.playerKey]}</b>}
        </div>
      ))}
    </div>
  );

  if (compact) {
    return (
      <details open className="panel compact-panel scoreboard-panel compact-side-panel">
        <summary className="panel-heading">
          <p className="eyebrow">{gameBundle.ui.playerPlural}</p>
          <h2>Scores</h2>
        </summary>
        {content}
      </details>
    );
  }

  return (
    <section className="panel scoreboard-panel">
      <div className="panel-heading">
        <p className="eyebrow">{gameBundle.ui.playerPlural}</p>
        <h2>{me ? `You are ${playerTheme[me.playerKey].label}` : "Lobby"}</h2>
      </div>
      {content}
    </section>
  );
}

function commandTitle(state: GameState): string {
  if (state.combat) return `Battle for ${state.areas[state.combat.area].name}`;
  if (state.winner) return `${playerTheme[state.winner].label} wins`;
  if (!state.pending) return phaseLabel(state.phase);
  return `${playerTheme[state.pending.playerKey].label}: ${state.phase === "planning" ? "Place orders" : orderLabel(state.pending.type as OrderKind)}`;
}

function commandHint(state: GameState, playerId: string, interaction: InteractionMode, localOrders: Record<string, Order>): string {
  const playerKey = state.players.find((player) => player.id === playerId)?.playerKey;
  if (state.combat) {
    if (playerKey !== state.combat.attacker && playerKey !== state.combat.defender) return "Two rivals are fighting. The game continues once the battle is settled.";
    return state.combat.status === "revealed" ? "The battle is settled. Continue when you are ready." : `Choose a ${gameBundle.ui.combatCardLabel.toLowerCase()} to add to your strength.`;
  }
  if (state.winner) return "The game is over.";
  if (state.phase === "lobby") return "Waiting for everyone to be ready.";
  if (state.phase === "reveal") return "All orders are placed. Reveal them to begin resolving actions.";
  if (!state.pending) return "Waiting for the next step.";
  if (state.pending.playerKey !== playerKey) return `Waiting for ${playerTheme[state.pending.playerKey].label}.`;
  if (state.phase === "planning") {
    if (fixedOrders(state, playerId)) return "This mode sets everyone's opening orders. Submit them to begin.";
    const missing = getLegalOrderPlacements(state, playerId).filter((placement) => !localOrders[placement.area]).length;
    return missing > 0 ? `Give each of your territories a secret order. ${missing} left.` : "Every territory has an order. Submit when you are ready.";
  }
  if (state.phase === "disrupt") {
    if (interaction.type === "selectingDisruptTarget") return `Choose a highlighted enemy order to cancel from ${state.areas[interaction.from].name}.`;
    return "Choose a highlighted territory to cancel a neighbouring enemy order.";
  }
  if (state.phase === "advance") {
    if (!isAdvanceInteraction(interaction)) return "Choose a highlighted territory to move its units.";
    const from = state.areas[interaction.from].name;
    if (interaction.selectedUnits.length > 0) return `Click a highlighted destination for the selected units in ${from}, or deselect units to split them.`;
    return interaction.moves.length > 0 ? "Confirm the advance, or select more units to send elsewhere." : `Select units in ${from} to move.`;
  }
  return "Choose a highlighted territory to collect from or recruit in.";
}

export function ActionPanel({ interaction, localOrders, state, playerId, warning, canRedo, canUndo, onInteraction, onSubmit, onSubmitLocalOrders, onClearLocalOrders, onRedo, onUndo, onSuggestOrders, onAutoplay }: {
  interaction: InteractionMode;
  localOrders: Record<string, Order>;
  state: GameState;
  playerId: string;
  warning: string;
  canRedo: boolean;
  canUndo: boolean;
  onInteraction: (mode: InteractionMode) => void;
  onSubmit: (command: Command) => void;
  onSubmitLocalOrders: () => void;
  onClearLocalOrders: () => void;
  onRedo: () => void;
  onUndo: () => void;
  onSuggestOrders: () => void;
  onAutoplay: () => void;
}) {
  const me = state.players.find((player) => player.id === playerId);
  const acting = !state.combat && !!me && me.playerKey === state.pending?.playerKey;
  const canReveal = state.phase === "reveal" && !!me;

  return (
    <section className="panel action-card current-command">
      <div className="panel-heading">
        <p className="eyebrow">Command</p>
        <h2>{commandTitle(state)}</h2>
      </div>
      <p className="command-hint" aria-live="polite">{commandHint(state, playerId, interaction, localOrders)}</p>

      {warning && <p className="warning" role="alert">{warning}</p>}

      {canReveal && <button className="primary" onClick={() => onSubmit({ type: "revealOrders", playerId })}>Reveal orders</button>}
      {acting && state.phase === "planning" && (
        <PlanningControls fixed={!!fixedOrders(state, playerId)} localOrders={localOrders} state={state} playerId={playerId} canRedo={canRedo} canUndo={canUndo} onSubmit={onSubmitLocalOrders} onClear={onClearLocalOrders} onRedo={onRedo} onUndo={onUndo} onSuggest={onSuggestOrders} />
      )}
      {acting && state.phase === "disrupt" && (
        <button onClick={() => onSubmit({ type: "skipDisrupt", playerId })}>Pass · drop remaining {orderLabel("disrupt")} orders</button>
      )}
      {acting && state.phase === "advance" && <AdvanceControls interaction={interaction} state={state} playerId={playerId} onInteraction={onInteraction} onSubmit={onSubmit} />}
      {acting && state.phase === "gather" && <GatherControls interaction={interaction} state={state} playerId={playerId} onInteraction={onInteraction} onSubmit={onSubmit} />}

      {(acting || canReveal) && (
        <details className="command-assist">
          <summary>Assist</summary>
          <button className="ghost" onClick={onAutoplay}>Auto-play this step · Space</button>
        </details>
      )}
    </section>
  );
}

function PlanningControls({ fixed, localOrders, state, playerId, canRedo, canUndo, onSubmit, onClear, onRedo, onUndo, onSuggest }: {
  fixed: boolean;
  localOrders: Record<string, Order>;
  state: GameState;
  playerId: string;
  canRedo: boolean;
  canUndo: boolean;
  onSubmit: () => void;
  onClear: () => void;
  onRedo: () => void;
  onUndo: () => void;
  onSuggest: () => void;
}) {
  const required = getOwnOccupiedAreas(state, playerId);
  const placed = required.filter((area) => localOrders[area]).length;
  return (
    <>
      <div className="order-progress">
        <strong>{placed}/{required.length}</strong>
        <span>orders placed</span>
      </div>
      <button className="primary" disabled={placed < required.length} onClick={onSubmit}>Submit orders</button>
      {!fixed && (
        <>
          <button onClick={onSuggest}>Suggest orders</button>
          <div className="planning-edit-actions">
            <button disabled={!canUndo} onClick={onUndo}>Undo</button>
            <button disabled={!canRedo} onClick={onRedo}>Redo</button>
            <button disabled={Object.keys(localOrders).length === 0} onClick={onClear}>Clear</button>
          </div>
        </>
      )}
    </>
  );
}

function AdvanceControls({ interaction, state, playerId, onInteraction, onSubmit }: {
  interaction: InteractionMode;
  state: GameState;
  playerId: string;
  onInteraction: (mode: InteractionMode) => void;
  onSubmit: (command: Command) => void;
}) {
  const from = isAdvanceInteraction(interaction) ? interaction.from : "";
  const selectedUnits = isAdvanceInteraction(interaction) ? interaction.selectedUnits : [];
  const moves = from ? currentAdvanceMoves(interaction, from) : [];
  const sourceUnits = from ? (state.units[from] ?? []).filter((unit) => unit.playerKey === state.pending?.playerKey) : [];
  return (
    <div className="stack">
      {moves.length > 0 && (
        <div className="advance-plan">
          {moves.map((move, index) => (
            <span key={`${move.to}-${index}`}>{move.units.map((unit) => unitLabel(unit.type)).join(", ")} → {state.areas[move.to].name}</span>
          ))}
        </div>
      )}
      {from && (
        <div className="unit-picker">
          {sourceUnits.map((unit, index) => {
            const selected = isUnitSelected(selectedUnits, unit.type, index);
            const assigned = isUnitAssignedToAdvance(interaction, from, unit.type, index);
            return (
              <button
                key={`${unit.type}-${index}`}
                className={`unit-choice ${selected ? "selected" : ""} ${assigned ? "assigned" : ""}`}
                aria-pressed={selected}
                disabled={assigned}
                onClick={() => onInteraction(toggleSelectedUnit(interaction, unit.type, index))}
              >
                <span><svg viewBox="-16 -16 32 32" aria-hidden="true"><UnitIcon type={unit.type} /></svg></span>{unitLabel(unit.type)}
              </button>
            );
          })}
        </div>
      )}
      {from && (
        <button className="primary" disabled={moves.length === 0} onClick={() => onSubmit(advanceDraftsToCommand(playerId, from, moves))}>
          Confirm {orderLabel("advance").toLowerCase()}
        </button>
      )}
      {from && <button onClick={() => onInteraction({ type: "selectingAdvanceSource" })}>Cancel</button>}
      {!from && <button onClick={() => onSubmit({ type: "skipAdvance", playerId })}>Pass · drop remaining {orderLabel("advance")} orders</button>}
    </div>
  );
}

function GatherControls({ interaction, state, playerId, onInteraction, onSubmit }: {
  interaction: InteractionMode;
  state: GameState;
  playerId: string;
  onInteraction: (mode: InteractionMode) => void;
  onSubmit: (command: Command) => void;
}) {
  const actions = getLegalGatherActions(state, playerId);
  const areaId = interaction.type === "selectingGather" ? interaction.areaId : undefined;
  const action = actions.find((candidate) => candidate.area === areaId) ?? (actions.length === 1 ? actions[0] : undefined);
  const resource = gameBundle.ui.features.resource.toLowerCase();
  return (
    <div className="stack">
      {!action && actions.map(({ area }) => (
        <button key={area} onClick={() => onInteraction({ type: "selectingGather", areaId: area })}>{state.areas[area].name}</button>
      ))}
      {action && (
        <>
          <strong>{state.areas[action.area].name}</strong>
          <button className="primary" onClick={() => onSubmit({ type: "gather", playerId, area: action.area })}>Collect {action.amount} {resource}</button>
          {action.recruits.map(({ unit, cost }) => (
            <button key={unit} onClick={() => onSubmit({ type: "gather", playerId, area: action.area, recruit: unit })}>Recruit {unitLabel(unit).toLowerCase()} · {cost} {resource}</button>
          ))}
        </>
      )}
      <button onClick={() => onSubmit({ type: "skipGather", playerId })}>Pass · drop remaining {orderLabel("gather")} orders</button>
    </div>
  );
}

export function GameOver({ state, me, onNewGame }: { state: GameState; me?: GameState["players"][number]; onNewGame: () => void }) {
  if (!state.winner) return null;
  const standings = [...state.players].sort((left, right) => Number(right.playerKey === state.winner) - Number(left.playerKey === state.winner) || state.tracks.score[right.playerKey] - state.tracks.score[left.playerKey]);
  return (
    <section className="game-over" role="dialog" aria-label="Game over">
      <p className="eyebrow">Game over · Round {state.tracks.round}</p>
      <h2>{me?.playerKey === state.winner ? "Victory!" : `${playerTheme[state.winner].label} wins`}</h2>
      <ol>
        {standings.map((player) => (
          <li key={player.id} style={{ "--playerKey": playerTheme[player.playerKey].color } as CSSProperties}>
            <span className="sigil">{playerTheme[player.playerKey].sigil}</span>
            <strong>{playerTheme[player.playerKey].label}</strong>
            <span>{state.tracks.score[player.playerKey]} / {state.scoreTarget}</span>
          </li>
        ))}
      </ol>
      <button className="primary" onClick={onNewGame}>New game</button>
    </section>
  );
}

export function CombatCardsPanel({ me }: { me?: GameState["players"][number] }) {
  if (!me) return null;
  return (
    <details className="panel compact-panel">
      <summary className="panel-heading">
        <p className="eyebrow">{gameBundle.ui.combatCardPlural}</p>
        <h2>Hand</h2>
      </summary>
      <div className="card-hand">
        {me.hand.map((cardId) => {
          const card = combatCardsById[cardId];
          const used = me.usedCombatCards.includes(cardId);
          return (
            <button
              key={cardId}
              className={`playerKey-card ${used ? "used" : ""}`}
              style={{
                "--playerKey": playerTheme[me.playerKey].color,
                "--card-background": playerTheme[me.playerKey].cardStyle.background,
                "--card-foreground": playerTheme[me.playerKey].cardStyle.foreground,
                "--card-accent": playerTheme[me.playerKey].cardStyle.accent
              } as CSSProperties}
            >
              <strong>{card?.name ?? cardId}</strong>
              <span>{card?.strength ?? "?"}</span>
            </button>
          );
        })}
      </div>
    </details>
  );
}

export function AreaPanel({ area, state }: { area?: Area; state: GameState }) {
  if (!area) return null;
  const units = state.units[area.id] ?? [];
  return (
    <details className="panel compact-panel area-panel">
      <summary className="panel-heading">
        <p className="eyebrow">Selected Area</p>
        <h2>{area.name}</h2>
      </summary>
      <div className="detail-grid">
        <span>{area.type}</span>
        <span>{area.objective === 2 ? gameBundle.ui.features.majorObjective : area.objective === 1 ? gameBundle.ui.features.objective : `No ${gameBundle.ui.features.objective.toLowerCase()}`}</span>
        <span>{area.resourceSites} {gameBundle.ui.features.resource.toLowerCase()}</span>
        <span>{area.capacity} {gameBundle.ui.features.capacity.toLowerCase()}</span>
      </div>
      <p className="hint">Adjacent: {area.adjacent.map((id) => state.areas[id]?.name ?? id).join(", ")}</p>
      <UnitStack units={units} />
    </details>
  );
}

export function LogPanel({ state }: { state: GameState }) {
  return (
    <details className="panel compact-panel">
      <summary className="panel-heading">
        <p className="eyebrow">{gameBundle.ui.logLabel}</p>
        <h2>Game Log</h2>
      </summary>
      <ol className="log">
        {state.log.slice(-8).map((entry, index) => <li key={`${entry}-${index}`}>{entry}</li>)}
      </ol>
    </details>
  );
}
