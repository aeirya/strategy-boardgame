import { combatCardsById, playerTheme, gameBundle, type Area, type GameState, type Unit } from "@tabletop/rules";
import type { CSSProperties } from "react";
import { IconDesignPaths, getBoardIconDesign } from "./icons";
import { unitLabel } from "./labels";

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
