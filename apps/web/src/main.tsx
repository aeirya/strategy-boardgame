import { getGameMode, getGameModeEntries, getLegalGatherActions, getLegalAdvanceActions, getLegalOrderPlacements, getLegalDisruptActions, playerTheme, gameBundle, specialOrderLimit, standardGameModeId, type Command, type GameState, type PlayerKey, type Order, type Unit } from "@tabletop/rules";
import { createRoot } from "react-dom/client";
import { useEffect, useMemo, useState } from "react";
import { availableOrder, canUseOrder, commitHistory, createHistory, cycleOrder, familyForShortcut, flipOrder, moveOrder, ordersEqual, placeOrder, redoHistory, removeOrder, undoHistory, type DraftHistory } from "./planningOrders";
import type { MapPoint } from "./visualMap";
import { GameTopbar } from "./GameTopbar";
import { Board, loadRegionNameMode, showRegionNamesStorageKey, type RegionNameMode } from "./Board";
import { CombatOverlay } from "./CombatOverlay";
import { BoardRail } from "./BoardRail";
import { orderLabel } from "./labels";
import { loadBoardStyle, saveBoardStyle, type BoardStyle } from "./boardStyle";
import { emptyPlacement, unitPlaceKey, type Placement } from "./placement";
import { KeyPanel } from "./KeyPanel";
import { useCarry } from "./carry";
import { useTokenHandling } from "./useTokenHandling";
import "./wood.css";
import { IconDesigner } from "./IconDesigner";
import { MapEditor } from "./MapEditor";
import { botId, nextBotCommand, nextPlayerCommand, suggestOrders } from "./bot";
import { createGameRequest, loadGame, loadSession, saveSession, sendCommand, useLocalBackend, watchGame } from "./client";
import { fixedOrders, minPlayers, modePlayerKeys, openMode, selectedMode, selectedModeId } from "./gameMode";
import { unitIconVersionEvent } from "./icons";
import { advanceDraftsToCommand, currentAdvanceMoves, currentAdvanceSelections, firstOccupiedArea, getLegalAdvanceDestinationsForDraft, getOwnOccupiedAreas, isAdvanceInteraction, isTypingTarget, isUnitAssignedToAdvance, selectedUnitTypes, toggleSelectedUnit, type InteractionMode } from "./interaction";
import { buildEffectiveStateWithMapDraft, loadMapEditorDraft, saveMapEditorDraft } from "./mapDraft";
import { AreaPanel, CombatCardsPanel, GameOver, InfluenceBoard, LogPanel, PlayerPanel } from "./panels";

const patternOpacityStorageKey = "tabletop-pattern-opacity";

const regionNoiseStorageKey = "tabletop-region-noise";

const strongRegionBordersStorageKey = "tabletop-strong-region-borders";

const regionBorderWidthStorageKey = "tabletop-region-border-width";

const orderCursorPreviewStorageKey = "tabletop-order-cursor-preview";

function App() {
  const [savedSession] = useState(loadSession);
  const [gameId, setGameId] = useState(savedSession?.gameId ?? "");
  const [joinCode, setJoinCode] = useState("");
  const [playerId, setPlayerId] = useState(() => savedSession?.playerId ?? newId());
  const [name, setName] = useState("Player");
  const [playerKey, setPlayerKey] = useState<PlayerKey>(modePlayerKeys[0]);
  const [state, setState] = useState<GameState | null>(null);
  const [selectedArea, setSelectedArea] = useState<string>("");
  const [botEnabled, setBotEnabled] = useState(savedSession?.botEnabled ?? false);
  const [interaction, setInteraction] = useState<InteractionMode>({ type: "idle" });
  const [draftHistory, setDraftHistory] = useState<DraftHistory>(() => createHistory());
  const localOrders = draftHistory.present.orders;
  const localOrderPositions = draftHistory.present.positions;
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [, setUnitIconVersion] = useState(0);
  const [hash, setHash] = useState(() => window.location.hash);
  const [patternOpacity, setPatternOpacity] = useState(() => {
    const saved = window.localStorage.getItem(patternOpacityStorageKey);
    const parsed = saved ? Number(saved) : 42;
    return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 42;
  });
  const [regionNoise, setRegionNoise] = useState(() => {
    const saved = window.localStorage.getItem(regionNoiseStorageKey);
    const parsed = saved ? Number(saved) : 28;
    return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 28;
  });
  const [regionNameMode, setRegionNameMode] = useState<RegionNameMode>(() => loadRegionNameMode());
  const [strongRegionBorders, setStrongRegionBorders] = useState(() => window.localStorage.getItem(strongRegionBordersStorageKey) === "true");
  const [regionBorderWidth, setRegionBorderWidth] = useState(() => loadNumberSetting(regionBorderWidthStorageKey, 5.2, 2, 10));
  const [orderCursorPreview, setOrderCursorPreview] = useState(() => window.localStorage.getItem(orderCursorPreviewStorageKey) !== "false");
  const [mapEditorDraft, setMapEditorDraft] = useState(loadMapEditorDraft);
  const [warning, setWarning] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [focusPlayer, setFocusPlayer] = useState<PlayerKey | null>(null);
  useEffect(() => {
    if (!focusPlayer) return;
    const clear = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") setFocusPlayer(null); };
    window.addEventListener("keydown", clear);
    return () => window.removeEventListener("keydown", clear);
  }, [focusPlayer]);
  const [boardStyle, setBoardStyle] = useState(loadBoardStyle);
  const [placement, setPlacement] = useState<Placement>(() => loadPlacement(savedSession?.gameId));
  const me = state?.players.find((player) => player.id === playerId);
  const effectiveState = useMemo(() => state ? buildEffectiveStateWithMapDraft(state, mapEditorDraft) : null, [state, mapEditorDraft]);
  const selected = selectedArea && effectiveState ? effectiveState.areas[selectedArea] : undefined;
  const currentPlayerKey = me?.playerKey;
  const myTurn = !!state?.pending && state.pending.type !== "combat" && state.players.some((player) => player.id === playerId && player.playerKey === state.pending?.playerKey);
  const showIconDesigner = hash === "#icon-designer";
  const showMapEditor = hash === "#map-editor";
  const canStart = !!state && state.players.length >= minPlayers && state.players.every((player) => player.ready);
  const gameStarted = !!effectiveState && effectiveState.phase !== "lobby";

  useEffect(() => {
    if (!gameId) return;
    let current = true;
    const stopWatching = watchGame(gameId, playerId, setState);
    void loadGame(gameId, playerId).then((loaded) => {
      if (!current) return;
      if (!loaded) {
        leaveGame();
        setWarning("That game no longer exists.");
        return;
      }
      setState(loaded);
      const joined = loaded.players.find((player) => player.id === playerId);
      setSelectedArea((area) => area || (joined && firstOccupiedArea(loaded, joined.playerKey)) || "");
    }).catch(showError);
    return () => {
      current = false;
      stopWatching();
    };
  }, [gameId, playerId]);

  useEffect(() => {
    if (gameId) saveSession({ gameId, playerId, modeId: selectedModeId, botEnabled });
  }, [botEnabled, gameId, playerId]);

  useEffect(() => {
    if (!botEnabled || !gameId || !state) return;
    const command = nextBotCommand(state, playerId);
    if (!command) return;
    // Give people time to read a battle between two AI players.
    const delay = command.type === "continueCombat" ? 1800 : state.phase === "planning" ? 200 : 650;
    const timer = window.setTimeout(() => {
      // Command responses show the acting player's view, so always reload our own.
      void sendCommand(gameId, command)
        .catch((error) => console.warn(error))
        .then(() => loadGame(gameId, playerId))
        .then((next) => next && setState(next))
        .catch(showError);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [botEnabled, gameId, playerId, state]);

  useEffect(() => {
    if (!state || !me) return;
    setWarning("");
    if (state.phase !== "planning") {
      setDraftHistory(createHistory());
    }
    if (state.phase === "planning" && myTurn) {
      setInteraction({ type: "placingOrder" });
      const fixed = fixedOrders(state, playerId);
      if (fixed) setDraftHistory(createHistory({ orders: fixed, positions: {} }));
    }
    else if (state.phase === "disrupt" && myTurn) setInteraction({ type: "selectingDisruptSource" });
    else if (state.phase === "advance" && myTurn) setInteraction({ type: "selectingAdvanceSource" });
    else if (state.phase === "gather" && myTurn) setInteraction({ type: "selectingGather" });
    else setInteraction({ type: "idle" });
    // Every player action changes the log, so this restarts the prompt once per action, not once per broadcast.
  }, [myTurn, !me, state?.phase, state?.pending?.playerKey, state?.log.length]);

  useEffect(() => {
    window.localStorage.setItem(patternOpacityStorageKey, String(patternOpacity));
  }, [patternOpacity]);

  useEffect(() => {
    window.localStorage.setItem(regionNoiseStorageKey, String(regionNoise));
  }, [regionNoise]);

  useEffect(() => {
    window.localStorage.setItem(showRegionNamesStorageKey, regionNameMode);
  }, [regionNameMode]);

  useEffect(() => {
    window.localStorage.setItem(strongRegionBordersStorageKey, String(strongRegionBorders));
  }, [strongRegionBorders]);

  useEffect(() => {
    window.localStorage.setItem(regionBorderWidthStorageKey, String(regionBorderWidth));
  }, [regionBorderWidth]);

  useEffect(() => {
    window.localStorage.setItem(orderCursorPreviewStorageKey, String(orderCursorPreview));
  }, [orderCursorPreview]);

  useEffect(() => {
    saveMapEditorDraft(mapEditorDraft);
  }, [mapEditorDraft]);

  useEffect(() => {
    const refreshHash = () => setHash(window.location.hash);
    const refreshIcons = () => setUnitIconVersion((version) => version + 1);
    window.addEventListener("hashchange", refreshHash);
    window.addEventListener(unitIconVersionEvent, refreshIcons);
    return () => {
      window.removeEventListener("hashchange", refreshHash);
      window.removeEventListener(unitIconVersionEvent, refreshIcons);
    };
  }, []);

  function showError(error: unknown) {
    reject(error instanceof Error ? error.message : "Something went wrong.");
  }

  function changeBoardStyle(style: BoardStyle) {
    saveBoardStyle(style);
    setBoardStyle(style);
  }

  function updatePlacement(change: (current: Placement) => Placement) {
    setPlacement((current) => {
      const next = change(current);
      window.sessionStorage.setItem(placementKey(gameId), JSON.stringify(next));
      return next;
    });
  }

  const chooseOrderTile = (areaId: string, tile?: MapPoint) => {
    if (tile) updatePlacement((current) => ({ ...current, orders: { ...current.orders, [areaId]: tile } }));
  };

  function leaveGame() {
    setPlacement(emptyPlacement);
    saveSession(null);
    setGameId("");
    setState(null);
    setSelectedArea("");
    setBotEnabled(false);
    setDraftHistory(createHistory());
    setPlayerId(newId());
  }

  async function hostGame() {
    try {
      const id = await createGameRequest();
      const next = await sendCommand(id, { type: "join", playerId, name, playerKey });
      setGameId(id);
      setState(next);
    } catch (error) {
      showError(error);
    }
  }

  async function joinGame() {
    const id = joinCode.trim();
    try {
      const lobby = await loadGame(id, playerId);
      if (!lobby) throw new Error("No game has that ID.");
      if (lobby.modeId !== selectedModeId) throw new Error(`That game uses the ${getGameMode(lobby.modeId)?.name ?? "Standard"} mode. Choose it under Mode, then join again.`);
      if (lobby.phase !== "lobby") throw new Error("That game has already started.");
      const taken = new Set(lobby.players.map((player) => player.playerKey));
      const key = taken.has(playerKey) ? modePlayerKeys.find((candidate) => !taken.has(candidate)) : playerKey;
      if (!key) throw new Error("That game is full.");
      const next = await sendCommand(id, { type: "join", playerId, name, playerKey: key });
      setGameId(id);
      setState(next);
    } catch (error) {
      showError(error);
    }
  }

  /** Adds ready AI players to a lobby until it holds the wanted number of players. */
  async function fillWithBots(id: string, count: number) {
    const lobby = await loadGame(id, playerId);
    const taken = new Set(lobby?.players.map((player) => player.playerKey));
    const open = modePlayerKeys.filter((candidate) => !taken.has(candidate));
    for (const key of open.slice(0, Math.max(0, count - taken.size))) {
      await sendCommand(id, { type: "join", playerId: botId(key), name: "AI", playerKey: key });
      await sendCommand(id, { type: "ready", playerId: botId(key), ready: true });
    }
  }

  async function addBots() {
    try {
      await fillWithBots(gameId, modePlayerKeys.length);
      setBotEnabled(true);
      setState(await loadGame(gameId, playerId));
    } catch (error) {
      showError(error);
    }
  }

  async function startSoloGame(kind: "full" | "combatTest") {
    try {
      const id = await createGameRequest();
      await sendCommand(id, { type: "join", playerId, name, playerKey });
      await sendCommand(id, { type: "ready", playerId, ready: true });
      await fillWithBots(id, kind === "full" ? modePlayerKeys.length : 3);
      await sendCommand(id, kind === "full" ? { type: "start" } : { type: "startCombatTest", playerId });
      const next = await loadGame(id, playerId);
      setGameId(id);
      setBotEnabled(true);
      setState(next);
      setSelectedArea((kind === "combatTest" ? gameBundle.testScenario?.attackerFrom : firstOccupiedArea(next, playerKey)) ?? "");
    } catch (error) {
      showError(error);
    }
  }

  async function submit(command: Command) {
    if (!gameId) return;
    try {
      setState(await sendCommand(gameId, command));
    } catch (error) {
      showError(error);
    }
  }

  function suggestLocalOrders() {
    if (!me || !state) return;
    setDraftHistory((history) => commitHistory(history, { orders: suggestOrders(state, playerId), positions: {} }));
  }

  function autoplayMyStep() {
    if (!state || !me) return;
    const command = nextPlayerCommand(state, me.id);
    if (command) void submit(command);
  }

  function placeLocalOrder(areaId: string, order: Order, position?: MapPoint) {
    const viewState = effectiveState ?? state;
    if (!viewState || !me) return;
    if (!getLegalOrderPlacements(viewState, playerId).some((placement) => placement.area === areaId)) {
      reject("Choose one of your occupied territories.");
      return;
    }
    if (fixedOrders(viewState, playerId)) {
      reject("This mode sets the opening orders.");
      return;
    }
    const specialLimit = specialOrderLimit(viewState, me.playerKey);
    if (!canUseOrder(localOrders, order, specialLimit, areaId)) {
      reject("That order token is not available.");
      return;
    }
    chooseOrderTile(areaId, position);
    setDraftHistory((history) => commitHistory(history, placeOrder(history.present, areaId, order, position)));
    setSelectedOrder(null);
    setSelectedArea(areaId);
    setInteraction({ type: "placingOrder" });
  }

  function flipLocalOrder(areaId: string) {
    const current = localOrders[areaId];
    if (current) placeLocalOrder(areaId, flipOrder(current));
  }

  function removeLocalOrder(areaId: string) {
    if (state && fixedOrders(state, playerId)) return;
    setDraftHistory((history) => commitHistory(history, removeOrder(history.present, areaId)));
    setSelectedArea(areaId);
    setInteraction({ type: "placingOrder", areaId });
  }

  function submitLocalOrders() {
    const viewState = effectiveState ?? state;
    if (!viewState || !me) return;
    const required = getOwnOccupiedAreas(viewState, playerId);
    const missing = required.filter((area) => !localOrders[area]);
    if (missing.length > 0) {
      reject(`Missing orders for ${missing.map((area) => viewState.areas[area].name).join(", ")}.`);
      return;
    }
    void submit({ type: "placeOrders", playerId, orders: Object.fromEntries(required.map((area) => [area, localOrders[area]])) });
  }

  const carry = useCarry();
  const { liftTrayOrder, liftBoardOrder, liftUnit } = useTokenHandling({
    lift: carry.lift,
    state: effectiveState,
    playerId,
    interaction,
    localOrders,
    setInteraction,
    placeOrder: placeLocalOrder,
    moveOrder: moveLocalOrder,
    removeOrder: removeLocalOrder,
    settleOrder: chooseOrderTile,
    arrangeUnits: (areaId, unit, tiles) => updatePlacement((current) => {
      const key = unitPlaceKey(areaId, unit);
      return { ...current, units: { ...current.units, [key]: tiles(current.units[key] ?? []).slice(0, 8) } };
    }),
    submit: (command) => void submit(command),
    orderByDrag: (areaId, order) => {
      if (!me || !effectiveState) return;
      const side = availableOrder(localOrders, order, specialOrderLimit(effectiveState, me.playerKey), areaId);
      if (side) placeLocalOrder(areaId, side);
      else reject(`No ${orderLabel(order.kind).toLowerCase()} token is left.`);
    },
    reject
  });

  function handleAreaClick(areaId: string) {
    const viewState = effectiveState ?? state;
    if (!viewState) return;
    setSelectedArea(areaId);
    setWarning("");
    if (!me || !myTurn) return;

    if (viewState.phase === "planning") {
      if (!getLegalOrderPlacements(viewState, playerId).some((placement) => placement.area === areaId)) {
        reject("Orders can only be placed where you have units.");
        return;
      }
      if (selectedOrder) {
        placeLocalOrder(areaId, selectedOrder);
        return;
      }
      setInteraction({ type: "placingOrder", areaId });
      return;
    }

    if (interaction.type === "selectingDisruptTarget") {
      const disruptAction = getLegalDisruptActions(viewState, playerId).find((action) => action.from === interaction.from);
      if (disruptAction?.targets.includes(areaId)) {
        void submit({ type: "disrupt", playerId, from: interaction.from, target: areaId });
        setInteraction({ type: "selectingDisruptSource" });
      } else {
        reject("That order cannot be disrupted from here.");
      }
      return;
    }

    if (viewState.phase === "disrupt") {
      if (getLegalDisruptActions(viewState, playerId).some((action) => action.from === areaId)) setInteraction({ type: "selectingDisruptTarget", from: areaId });
      else reject("Choose a territory with one of your disrupt orders.");
      return;
    }

    if (interaction.type === "selectingUnits" || interaction.type === "selectingAdvanceDestination") {
      if (interaction.from === areaId) {
        setInteraction({ type: "selectingAdvanceSource" });
        setWarning("");
        return;
      }
      const selectedTypes = selectedUnitTypes(interaction.selectedUnits);
      if (selectedTypes.length > 0 && getLegalAdvanceDestinationsForDraft(viewState, playerId, interaction).includes(areaId)) {
        setInteraction({
          type: "selectingUnits",
          from: interaction.from,
          selectedUnits: [],
          moves: [...interaction.moves, { to: areaId, units: interaction.selectedUnits }]
        });
      } else {
        reject(selectedTypes.length > 0 ? "That destination is not legal for the selected units." : "Select at least one unit first.");
      }
      return;
    }

    if (viewState.phase === "advance") {
      const action = getLegalAdvanceActions(viewState, playerId).find((candidate) => candidate.from === areaId && candidate.destinations.length > 0);
      if (action) {
        const movableUnits = (viewState.units[areaId] ?? []).flatMap((unit, index) =>
          unit.playerKey === me.playerKey && action.unitDestinations[unit.type]?.length
            ? [{ type: unit.type, index }]
            : []
        );
        setInteraction({
          type: "selectingUnits",
          from: areaId,
          selectedUnits: movableUnits,
          moves: []
        });
      }
      else reject("Choose a territory with one of your advance orders.");
      return;
    }

    if (viewState.phase === "gather") {
      if (getLegalGatherActions(viewState, playerId).some((action) => action.area === areaId)) setInteraction({ type: "selectingGather", areaId });
      else reject("Choose a territory with one of your gather orders.");
    }
  }

  function moveLocalOrder(from: string, to: string, position?: MapPoint) {
    chooseOrderTile(to, position);
    if (from === to) return;
    setDraftHistory((history) => commitHistory(history, moveOrder(history.present, from, to, position)));
    setSelectedArea(to);
  }

  function clearLocalOrders() {
    if (Object.keys(localOrders).length === 0 || !window.confirm("Clear all drafted orders?")) return;
    setDraftHistory((history) => commitHistory(history, { orders: {}, positions: {} }));
  }

  function handleUnitClick(areaId: string, unit: Unit, index: number) {
    if (!state || !me || !myTurn || state.phase !== "advance") return;
    if (unit.playerKey !== me.playerKey) return;
    if (!getLegalAdvanceActions(state, playerId).some((action) => action.from === areaId)) {
      reject("Choose units from a territory with one of your advance orders.");
      return;
    }
    if (isUnitAssignedToAdvance(interaction, areaId, unit.type, index)) {
      reject("That unit is already assigned to this advance.");
      return;
    }
    const next = toggleSelectedUnit({
      type: "selectingUnits",
      from: areaId,
      selectedUnits: currentAdvanceSelections(interaction, areaId),
      moves: currentAdvanceMoves(interaction, areaId)
    }, unit.type, index);
    setSelectedArea(areaId);
    setWarning("");
    setInteraction(next);
  }

  function reject(message: string) {
    setWarning(message);
    window.setTimeout(() => setWarning((current) => current === message ? "" : current), 2200);
  }

  useEffect(() => {
    if (!effectiveState || !me) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      // Space and Enter keep their normal meaning on focused buttons.
      if (isFocusedControl(event.target)) return;
      if (event.repeat || isTypingTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === " " && !effectiveState.combat && (myTurn || effectiveState.phase === "reveal")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        autoplayMyStep();
        return;
      }
      if (event.key !== "Enter" || effectiveState.phase !== "advance" || !myTurn || !isAdvanceInteraction(interaction)) return;
      const moves = currentAdvanceMoves(interaction, interaction.from);
      if (moves.length === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void submit(advanceDraftsToCommand(playerId, interaction.from, moves));
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [effectiveState, interaction, me, myTurn, playerId]);

  useEffect(() => {
    if (!effectiveState || !me || effectiveState.phase !== "planning" || !myTurn) return;
    const relevant = getLegalOrderPlacements(effectiveState, playerId).map((placement) => placement.area);
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (isTypingTarget(event.target)) return;
      if (event.key === "Enter" && isFocusedControl(event.target)) return;
      const family = familyForShortcut(event.key);
      if (family) {
        event.preventDefault();
        const base = family.variants[0].order;
        const next = event.shiftKey ? cycleOrder(base, 1, localOrders, specialOrderLimit(effectiveState, me.playerKey)) : base;
        setSelectedOrder(canUseOrder(localOrders, next, specialOrderLimit(effectiveState, me.playerKey)) ? next : base);
        setInteraction({ type: "placingOrder" });
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        setDraftHistory((history) => event.shiftKey ? redoHistory(history) : undoHistory(history));
        return;
      }
      if (event.key === "Tab") {
        event.preventDefault();
        const candidates = relevant.filter((area) => !localOrders[area]);
        const list = candidates.length ? candidates : relevant;
        const current = list.indexOf(selectedArea);
        const next = (current + (event.shiftKey ? -1 : 1) + list.length) % list.length;
        if (list[next]) setSelectedArea(list[next]);
        return;
      }
      if (event.key === "Escape") {
        setSelectedOrder(null);
        setInteraction({ type: "placingOrder" });
        return;
      }
      if (event.key.toLowerCase() === "c" && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        clearLocalOrders();
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && localOrders[selectedArea]) {
        event.preventDefault();
        removeLocalOrder(selectedArea);
        return;
      }
      if ((event.key === "Shift" || event.key === "Alt") && (localOrders[selectedArea] || selectedOrder)) {
        const current = localOrders[selectedArea] ?? selectedOrder;
        if (!current) return;
        const next = cycleOrder(current, event.key === "Shift" ? 1 : -1, localOrders, specialOrderLimit(effectiveState, me.playerKey), localOrders[selectedArea] ? selectedArea : undefined);
        if (ordersEqual(current, next)) reject(event.key === "Shift" ? "No stronger legal variant is available." : "No weaker variant is available.");
        else if (localOrders[selectedArea]) placeLocalOrder(selectedArea, next);
        else setSelectedOrder(next);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        if (selectedOrder && relevant.includes(selectedArea)) placeLocalOrder(selectedArea, selectedOrder);
        else if (!selectedOrder && interaction.type !== "placingOrder") return;
        else if (relevant.every((area) => localOrders[area])) submitLocalOrders();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [effectiveState, interaction.type, localOrders, me, myTurn, playerId, selectedArea, selectedOrder]);

  return (
    <main className={gameStarted ? `game-started ${drawerOpen ? "drawer-open" : ""}` : undefined}>
      {!gameStarted && (
        <>
          <section className="hero">
            <div>
              <p className="eyebrow">{gameBundle.ui.eyebrow}</p>
              <h1>{gameBundle.ui.title}</h1>
              <p className="subtitle">{gameBundle.ui.subtitle}</p>
            </div>
            {!gameId && (
              <div className="hero-actions">
                <button className="primary" onClick={() => void startSoloGame("full")}>Play against AI</button>
                {!useLocalBackend && <button onClick={() => void hostGame()}>Host a game</button>}
              </div>
            )}
          </section>

          {warning && <p className="warning" role="alert">{warning}</p>}

          {!gameId ? (
            <section className="toolbar" aria-label="Game setup">
              <label>
                Name
                <input value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label>
                {gameBundle.ui.playerLabel}
                <select value={playerKey} onChange={(event) => setPlayerKey(event.target.value)}>
                  {modePlayerKeys.map((candidate) => <option key={candidate} value={candidate}>{playerTheme[candidate].label}</option>)}
                </select>
              </label>
              <label>
                Mode
                <select value={selectedModeId} onChange={(event) => openMode(event.target.value)}>
                  <option value={standardGameModeId}>Standard</option>
                  {getGameModeEntries().map(([modeId, mode]) => <option key={modeId} value={modeId}>{mode.name}</option>)}
                </select>
              </label>
              {!useLocalBackend && <form className="join-form" onSubmit={(event) => { event.preventDefault(); void joinGame(); }}>
                <label>
                  Join with a game ID
                  <input value={joinCode} onChange={(event) => setJoinCode(event.target.value)} placeholder="Paste game ID" />
                </label>
                <button disabled={!joinCode.trim()}>Join</button>
              </form>}
            </section>
          ) : (
            <section className="toolbar" aria-label="Lobby">
              <label>
                Game ID · share to invite
                <input readOnly value={gameId} onFocus={(event) => event.target.select()} />
              </label>
              <button disabled={!me} onClick={() => void submit({ type: "ready", playerId, ready: !me?.ready })}>{me?.ready ? "Not ready" : "Ready"}</button>
              <button disabled={!state || state.players.length >= modePlayerKeys.length} onClick={() => void addBots()}>Fill with AI</button>
              <button className="primary" disabled={!canStart} onClick={() => void submit({ type: "start" })}>Start game</button>
              <button onClick={leaveGame}>Leave</button>
              {!canStart && <p className="hint">Needs at least {minPlayers} players, all ready.</p>}
            </section>
          )}

          {!gameId && (
            <section className="panel how-to-play">
              {selectedMode?.description && <p>{selectedMode.description}</p>}
              <h2>How to play</h2>
              <ol>
                <li><strong>Plan.</strong> Give every territory holding your units one secret order.</li>
                <li><strong>Act.</strong> Orders are revealed, then players take turns resolving them one at a time.</li>
                <li><strong>Fight.</strong> Entering an enemy territory starts a battle: units, orders and support, plus one secret {gameBundle.ui.combatCardLabel.toLowerCase()} each. The loser's units there are destroyed.</li>
                <li><strong>Win.</strong> Control {selectedMode?.scoreTarget ?? gameBundle.rules.scoreTarget} {gameBundle.ui.features.objective.toLowerCase()} territories, or have the most after round {gameBundle.rules.maxRounds}.</li>
              </ol>
              <div className="tool-links">
                <button className="ghost" onClick={() => void startSoloGame("combatTest")}>Combat test</button>
                <a className="tool-link" href="#icon-designer">Icon designer</a>
                <a className="tool-link" href="#map-editor">Map editor</a>
              </div>
            </section>
          )}
        </>
      )}

      {gameStarted && effectiveState && (
        <GameTopbar
          botEnabled={botEnabled}
          drawerOpen={drawerOpen}
          onToggleDrawer={() => setDrawerOpen((open) => !open)}
          gameId={gameId}
          hash={hash}
          me={me}
          state={effectiveState}
          focusPlayer={focusPlayer}
          onFocusPlayer={setFocusPlayer}
          onBotEnabledChange={setBotEnabled}
          onLeave={() => {
            if (effectiveState.winner || window.confirm("Leave this game? You will not be able to rejoin it.")) leaveGame();
          }}
        />
      )}

      {showIconDesigner && <IconDesigner onClose={() => {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        setHash("");
      }} />}

      {showMapEditor && <MapEditor draft={mapEditorDraft} state={state} onDraftChange={setMapEditorDraft} onClose={() => {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        setHash("");
      }} />}

      {!showMapEditor && effectiveState ? (
        <>
          <div className="layout">
            <section className="war-table" aria-label="Game board">
              <Board
                currentPlayerKey={currentPlayerKey}
                interaction={interaction}
                localOrders={localOrders}
                localOrderPositions={localOrderPositions}
                mapDraft={mapEditorDraft}
                orderCursorPreview={orderCursorPreview}
                playerId={playerId}
                selectedOrder={selectedOrder}
                selectedArea={selectedArea}
                patternOpacity={patternOpacity}
                regionBorderWidth={regionBorderWidth}
                regionNoise={regionNoise}
                regionNameMode={regionNameMode}
                strongRegionBorders={strongRegionBorders}
                state={effectiveState}
                onPatternOpacityChange={setPatternOpacity}
                onRegionBorderWidthChange={setRegionBorderWidth}
                onRegionNoiseChange={setRegionNoise}
                onRegionNameModeChange={setRegionNameMode}
                onFlipLocalOrder={flipLocalOrder}
                carryLegal={carry.legal}
                carryTile={carry.overTile}
                carryNote={carry.note}
                focusPlayer={focusPlayer}
                onDigIn={(areaId) => {
                  if (!me || !myTurn || !effectiveState || effectiveState.phase !== "planning") return;
                  if (localOrders[areaId]) return flipLocalOrder(areaId);
                  const side = availableOrder(localOrders, { kind: "defend" }, specialOrderLimit(effectiveState, me.playerKey), areaId);
                  if (side) placeLocalOrder(areaId, side);
                  else reject("No defend token is left.");
                }}
                boardStyle={boardStyle}
                onBoardStyleChange={changeBoardStyle}
                placement={placement}
                carryOver={carry.overArea}
                onLiftOrder={liftBoardOrder}
                onLiftUnit={liftUnit}
                onPlaceOrder={placeLocalOrder}
                onStrongRegionBordersChange={setStrongRegionBorders}
                onOrderCursorPreviewChange={setOrderCursorPreview}
                onSelectOrder={setSelectedOrder}
                onSelect={handleAreaClick}
                onDismissOrderPicker={() => {
                  if (effectiveState.phase === "planning" && interaction.type === "placingOrder" && interaction.areaId) {
                    setInteraction({ type: "placingOrder" });
                  }
                }}
                onUnitSelect={handleUnitClick}
              />
              {effectiveState.combat && me && (
                <CombatOverlay
                  combat={effectiveState.combat}
                  me={me}
                  state={effectiveState}
                  onSubmit={submit}
                />
              )}
              {!effectiveState.combat && <GameOver state={effectiveState} me={me} onNewGame={leaveGame} />}
              {gameStarted && <BoardRail
                carryLegal={carry.legal}
                carryOver={carry.overArea}
                interaction={interaction}
                localOrders={localOrders}
                state={effectiveState}
                playerId={playerId}
                selectedOrder={selectedOrder}
                warning={warning}
                onInteraction={setInteraction}
                onSelectOrder={setSelectedOrder}
                onLiftOrder={liftTrayOrder}
                onSubmit={submit}
                onSubmitLocalOrders={submitLocalOrders}
                onClearLocalOrders={clearLocalOrders}
                canUndo={draftHistory.past.length > 0}
                canRedo={draftHistory.future.length > 0}
                onUndo={() => setDraftHistory((history) => undoHistory(history))}
                onRedo={() => setDraftHistory((history) => redoHistory(history))}
                onSuggestOrders={suggestLocalOrders}
                onAutoplay={autoplayMyStep}
              />}
              {carry.ghost}
            </section>

            <aside className="side-panel">
              <AreaPanel area={selected} state={effectiveState} />
              <KeyPanel />
              <PlayerPanel state={effectiveState} me={me} compact={gameStarted} />
              <InfluenceBoard state={effectiveState} compact={gameStarted} />
              <CombatCardsPanel me={me} />
              <LogPanel state={effectiveState} />
            </aside>
          </div>
        </>
      ) : null}
    </main>
  );
}

function isFocusedControl(target: EventTarget | null) {
  return target instanceof Element && !!target.closest("button, summary, [role=button], [role=menuitem]");
}

const placementKey = (gameId: string) => `tabletop-placement-${gameId}`;

function loadPlacement(gameId?: string): Placement {
  try {
    const saved = gameId ? window.sessionStorage.getItem(placementKey(gameId)) : null;
    return saved ? { ...emptyPlacement, ...JSON.parse(saved) as Placement } : emptyPlacement;
  } catch {
    return emptyPlacement;
  }
}

/** crypto.randomUUID is unavailable when the page is opened over plain HTTP from another device. */
function newId() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function loadNumberSetting(key: string, fallback: number, min: number, max: number) {
  const saved = window.localStorage.getItem(key);
  const parsed = Number(saved);
  return saved !== null && Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

createRoot(document.getElementById("root")!).render(<App />);
