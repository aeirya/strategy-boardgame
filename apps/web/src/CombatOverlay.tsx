import { combatCardsById, playerTheme, gameBundle, type Command, type GameState, type PlayerKey } from "@tabletop/rules";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { isTypingTarget } from "./interaction";

export function CombatOverlay({ combat, me, state, onSubmit }: {
  combat: NonNullable<GameState["combat"]>;
  me: GameState["players"][number];
  state: GameState;
  onSubmit: (command: Command) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [selectedCard, setSelectedCard] = useState("");
  const [usedOpen, setUsedOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [drawerBounds, setDrawerBounds] = useState<CSSProperties>({});
  const involved = me.playerKey === combat.attacker || me.playerKey === combat.defender;
  const committed = combat.committedPlayerKeys.includes(me.playerKey);
  const available = me.hand.filter((card) => !me.usedCombatCards.includes(card));
  const opponent = me.playerKey === combat.attacker ? combat.defender : combat.attacker;
  const opponentCommitted = combat.committedPlayerKeys.includes(opponent);
  const attackerTotal = combat.attackerStrength ?? combat.attackerBaseStrength;
  const defenderTotal = combat.defenderStrength ?? combat.defenderBaseStrength;

  useEffect(() => {
    const warTable = overlayRef.current?.parentElement;
    if (!warTable) return;
    const updateDrawerBounds = () => {
      const bounds = warTable.getBoundingClientRect();
      setDrawerBounds({
        left: Math.max(6, bounds.left),
        width: Math.max(0, Math.min(bounds.width, window.innerWidth - Math.max(6, bounds.left) - 6))
      });
    };
    updateDrawerBounds();
    const observer = new ResizeObserver(updateDrawerBounds);
    observer.observe(warTable);
    window.addEventListener("resize", updateDrawerBounds);
    window.addEventListener("scroll", updateDrawerBounds, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateDrawerBounds);
      window.removeEventListener("scroll", updateDrawerBounds, true);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (event.key === " ") {
        event.preventDefault();
        if (combat.status === "revealed" && involved) onSubmit({ type: "continueCombat", playerId: me.id });
        else setExpanded((value) => !value);
      } else if (event.key === "Escape") setExpanded(false);
      else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const index = Math.max(0, available.indexOf(selectedCard));
        const offset = event.key === "ArrowRight" ? 1 : -1;
        setSelectedCard(available[(index + offset + available.length) % available.length] ?? "");
      } else if (/^[1-7]$/.test(event.key)) {
        setSelectedCard(available[Number(event.key) - 1] ?? selectedCard);
      } else if (event.key === "Enter") {
        // Handled here in full, so a focused card or button must not fire a second command.
        event.preventDefault();
        if (combat.status === "revealed" && involved) onSubmit({ type: "continueCombat", playerId: me.id });
        else if (selectedCard && !committed) onSubmit({ type: "playCombatCard", playerId: me.id, cardId: selectedCard });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [available.join("|"), combat.status, committed, involved, me.id, onSubmit, selectedCard]);

  const status = combat.status === "revealed"
    ? "Cards revealed"
    : committed
      ? opponentCommitted ? "Revealing cards…" : "Waiting for opponent…"
      : involved ? `Choose a ${gameBundle.ui.combatCardLabel.toLowerCase()}` : "Combatants are choosing…";

  return (
    <div ref={overlayRef} className={`combat-overlay ${expanded ? "expanded" : "collapsed"}`} style={{ "--combat-accent": playerTheme[me.playerKey].color } as CSSProperties}>
      <div className="combat-status-strip" aria-live="polite">
        <PlayerKeyBadge playerKey={combat.attacker} />
        <strong>{playerTheme[combat.attacker].label}</strong>
        <b>{attackerTotal}</b><span className="combat-blade">⚔</span><b>{defenderTotal}</b>
        <strong>{playerTheme[combat.defender].label}</strong>
        <PlayerKeyBadge playerKey={combat.defender} />
        <span className="combat-territory">{state.areas[combat.area]?.name}</span>
        <em>{status}</em>
      </div>

      {combat.status === "revealed" ? (expanded || involved) && (
        <section className="combat-reveal" style={drawerBounds} aria-label={`Revealed ${gameBundle.ui.combatCardPlural.toLowerCase()}`}>
          <div className="revealed-cards">
            <CombatCard cardId={combat.chosenCards[combat.attacker] ?? ""} playerKey={combat.attacker} />
            <span>VS</span>
            <CombatCard cardId={combat.chosenCards[combat.defender] ?? ""} playerKey={combat.defender} />
          </div>
          <div className="combat-result">
            <div><span>{attackerTotal === defenderTotal ? `Tie · ${gameBundle.ui.tracks.combatOrder} decides` : "Battle won by"}</span><strong>{combat.winner ? playerTheme[combat.winner].label : "—"}</strong></div>
            <b>{attackerTotal} — {defenderTotal}</b>
            {involved
              ? <button className="primary" onClick={() => onSubmit({ type: "continueCombat", playerId: me.id })}>Continue</button>
              : <button onClick={() => setExpanded(false)}>Hide result</button>}
          </div>
        </section>
      ) : committed || !involved ? (
        <button className="combat-collapsed-bar" style={drawerBounds} onClick={() => setExpanded((value) => !value)}>
          <PlayerKeyBadge playerKey={me.playerKey} />
          <span><strong>{committed ? "Card chosen" : status}</strong><small>{!involved ? `${combat.committedPlayerKeys.length} of 2 cards down` : opponentCommitted ? "Opponent ready" : "Opponent choosing…"}</small></span>
          <b>{expanded ? "Hide" : "Show"}</b>
        </button>
      ) : (
        <section className="combat-hand-drawer" style={drawerBounds}>
          <button className="combat-drawer-toggle" aria-label={expanded ? "Hide combat hand" : "Show combat hand"} onClick={() => setExpanded((value) => !value)}>{expanded ? "⌄" : "⌃"}</button>
          <header>
            <PlayerKeyBadge playerKey={me.playerKey} />
            <div><span>Choose a {gameBundle.ui.combatCardLabel}</span><strong>{playerTheme[me.playerKey].label} · {available.length} available</strong></div>
            <button className="ghost used-card-button" onClick={() => setUsedOpen((value) => !value)}>Used cards ({me.usedCombatCards.length})</button>
          </header>
          {usedOpen && <div className="used-card-popover">{me.usedCombatCards.length ? me.usedCombatCards.map((card) => <CombatCard key={card} cardId={card} playerKey={me.playerKey} disabled />) : <span>No cards used yet.</span>}</div>}
          <div className="combat-hand" role="listbox" aria-label={`Available ${gameBundle.ui.combatCardPlural.toLowerCase()}`}>
            {available.map((cardId, index) => (
              <CombatCard
                key={cardId}
                cardId={cardId}
                playerKey={me.playerKey}
                index={index}
                count={available.length}
                selected={selectedCard === cardId}
                onClick={() => setSelectedCard((current) => current === cardId ? "" : cardId)}
                onDoubleClick={() => onSubmit({ type: "playCombatCard", playerId: me.id, cardId })}
              />
            ))}
          </div>
          <footer>
            <span>← → browse · 1–7 select · Enter play · Space hide</span>
            <button className="ghost" disabled={!selectedCard} onClick={() => setSelectedCard("")}>Clear selection</button>
            <button className="primary" disabled={!selectedCard} onClick={() => onSubmit({ type: "playCombatCard", playerId: me.id, cardId: selectedCard })}>Play Card</button>
          </footer>
        </section>
      )}
    </div>
  );
}

function PlayerKeyBadge({ playerKey }: { playerKey: PlayerKey }) {
  return <span className="playerKey-badge" style={{ "--playerKey-color": playerTheme[playerKey].color } as CSSProperties} aria-label={`${playerTheme[playerKey].label} sigil`}>{playerTheme[playerKey].sigil}</span>;
}

function CombatCard({ cardId, playerKey, index = 0, count = 1, selected, disabled, onClick, onDoubleClick }: {
  cardId: string;
  playerKey: PlayerKey;
  index?: number;
  count?: number;
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
}) {
  const card = combatCardsById[cardId];
  const strength = card?.strength ?? "?";
  const offset = index - (count - 1) / 2;
  const name = card?.name ?? cardId;
  return (
    <button
      className={`combat-card ${selected ? "selected" : ""} ${disabled ? "used" : ""}`}
      disabled={disabled}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      role="option"
      aria-selected={selected}
      aria-label={`${name}, strength ${strength}`}
      style={{
        "--card-rotate": `${offset * 3.2}deg`,
        "--card-rise": `${Math.abs(offset) * 5}px`,
        "--playerKey-color": playerTheme[playerKey].color,
        "--card-background": playerTheme[playerKey].cardStyle.background,
        "--card-foreground": playerTheme[playerKey].cardStyle.foreground,
        "--card-accent": playerTheme[playerKey].cardStyle.accent
      } as CSSProperties}
    >
      <b className="card-strength">{strength}</b>
      <span className="card-sigil">{playerTheme[playerKey].sigil}</span>
      <span className="card-art" aria-hidden="true"><i>{card?.symbol ?? "◆"}</i></span>
      <strong>{name}</strong>
      {card?.text && <small>{card.text}</small>}
    </button>
  );
}
