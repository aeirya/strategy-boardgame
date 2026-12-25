import { gameBundle, playerTheme, type GameState, type PlayerKey } from "@tabletop/rules";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { HudIcon } from "./hudIcons";
import { OrderIcon } from "./icons";
import "./session-toolbar.css";

type GameTopbarProps = {
  botEnabled: boolean;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  gameId: string;
  hash: string;
  me?: GameState["players"][number];
  state: GameState;
  focusPlayer: PlayerKey | null;
  onFocusPlayer: (player: PlayerKey | null) => void;
  onBotEnabledChange: (enabled: boolean) => void;
  onLeave: () => void;
};

const toolLinks = [
  { label: "Icon designer", href: "#icon-designer" },
  { label: "Map editor", href: "#map-editor" }
] as const;

export function GameTopbar({ botEnabled, drawerOpen, focusPlayer, onFocusPlayer, gameId, hash, me, state, onBotEnabledChange, onLeave, onToggleDrawer }: GameTopbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    setMenuOpen(false);
  }, [hash]);

  useEffect(() => {
    if (!menuOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !toggleRef.current?.contains(target)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  async function copyGameId() {
    if (!gameId) return;
    try {
      await navigator.clipboard.writeText(gameId);
    } catch {
      return; // Clipboard access is blocked; the ID stays selectable in the menu.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 900);
  }

  return (
    <nav className="game-topbar" aria-label="Game navigation">
      <div className="game-topbar-status" aria-label="Game status">
        <span className="hud-chip" role="img" aria-label={`Round ${state.tracks.round} of ${gameBundle.rules.maxRounds}`} title={`Round ${state.tracks.round} of ${gameBundle.rules.maxRounds}`}>
          <HudIcon name="round" />
          <b>{state.tracks.round}<small>/{gameBundle.rules.maxRounds}</small></b>
        </span>
        <PhaseTrack state={state} />
        <div className="hud-players">
          {state.players.map((player) => {
            const theme = playerTheme[player.playerKey];
            const score = state.tracks.score[player.playerKey];
            const acting = state.pending?.playerKey === player.playerKey;
            const summary = `${theme.label}${player === me ? " (you)" : ""}: ${score} of ${state.scoreTarget}${acting ? ", to act" : ""}${state.winner === player.playerKey ? ", winner" : ""}`;
            const lands = Object.values(state.control).filter((key) => key === player.playerKey).length;
            const units = Object.values(state.units).flat().filter((unit) => unit.playerKey === player.playerKey).length;
            const focused = focusPlayer === player.playerKey;
            const holdings = `${summary}. Holds ${lands} territories with ${units} units. Press to show them on the map.`;
            return (
              <button type="button" key={player.id} className={`hud-player ${acting ? "acting" : ""} ${player === me ? "me" : ""} ${focused ? "focused" : ""}`} style={{ "--playerKey": theme.color } as CSSProperties} aria-label={holdings} title={holdings} aria-pressed={focused} onClick={() => onFocusPlayer(focused ? null : player.playerKey)}>
                <b>{state.winner === player.playerKey ? <HudIcon name="crown" /> : theme.sigil}</b>
                <span className="hud-pips">{Array.from({ length: state.scoreTarget }, (_, index) => <i key={index} className={index < score ? "won" : ""} />)}</span>
                <small aria-hidden="true">⬢{lands} ♟{units}</small>
              </button>
            );
          })}
        </div>
        {me && (
          <span className="hud-chip coin" role="img" aria-label={`${me.resource} ${gameBundle.ui.features.resource}`} title={`${gameBundle.ui.features.resource}: ${me.resource}`}>
            <HudIcon name="coin" />
            <b>{me.resource}</b>
          </span>
        )}
      </div>

      <div className="game-topbar-actions">
        <button type="button" className="game-topbar-action hud-button" aria-label="Details: territory, tracks, cards and log" title="Territory, tracks, cards and log" aria-pressed={drawerOpen} onClick={onToggleDrawer}>
          <HudIcon name="book" />
        </button>
        <div className="game-menu">
          <button
            ref={toggleRef}
            type="button"
            className="game-topbar-action hud-button"
            aria-label="Game menu"
            title="Game menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <HudIcon name="menu" />
          </button>

          {menuOpen && (
            <section ref={menuRef} className="session-menu-popover" aria-label="Game session details">
              <header>
                <strong>Game session</strong>
                <button className="session-menu-close" type="button" aria-label="Close game session details" onClick={() => setMenuOpen(false)}>×</button>
              </header>
              <DetailRow label="Player" value={me?.name ?? "Spectator"} />
              <DetailRow label={gameBundle.ui.playerLabel} value={me ? playerTheme[me.playerKey].label : ""} />
              <div className="session-detail-row session-id-row">
                <span>Game ID</span>
                <code>{gameId || "—"}</code>
                <button type="button" disabled={!gameId} onClick={() => void copyGameId()}>{copied ? "Copied" : "Copy"}</button>
              </div>
              <label className="session-ai-toggle">
                <input type="checkbox" checked={botEnabled} onChange={(event) => onBotEnabledChange(event.target.checked)} />
                <span>Run AI players from this browser</span>
              </label>
              <div className="session-menu-actions">
                {toolLinks.map(({ label, href }) => <a key={href} className="game-topbar-action" href={href}>{label}</a>)}
                <button type="button" className="game-topbar-action" onClick={onLeave}>Leave game</button>
              </div>
            </section>
          )}
        </div>
      </div>
    </nav>
  );
}

/** The round's steps as icons, with the current one lit. */
function PhaseTrack({ state }: { state: GameState }) {
  const steps = ["planning", "disrupt", "advance", "gather"] as const;
  const current = state.phase === "reveal" ? "planning" : state.phase;
  const label = `Phase: ${phaseLabel(state.phase)}`;
  return (
    <span className="hud-chip hud-phases" role="img" aria-label={label} title={label}>
      {steps.map((step) => (
        <span key={step} className={current === step ? "current" : ""}>
          {state.phase === "reveal" && step === "planning" ? <HudIcon name="eye" />
            : step === "planning" ? <HudIcon name="plan" />
              : <svg className="hud-icon" viewBox="-18 -18 36 36" aria-hidden="true"><OrderIcon kind={step} /></svg>}
        </span>
      ))}
    </span>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="session-detail-row">
      <span>{label}</span>
      <strong>{value || "—"}</strong>
    </div>
  );
}

function phaseLabel(phase: GameState["phase"]) {
  return phase.replace(/^\w/, (letter) => letter.toUpperCase());
}
