import { specialOrderLimit, getLegalOrderPlacements, playerTheme, gameBundle, type Area, type GameState, type PlayerKey, type Order, type Unit } from "@tabletop/rules";
import { useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { boardStyleOptions, type BoardStyle } from "./boardStyle";
import type { CarryHint } from "./carry";
import { clearOfIcons, layoutUnits, tileCenter, type Placement } from "./placement";
import type { UnitSpot } from "./useTokenHandling";
import { usePieceMotion } from "./pieceMotion";
import { canUseOrder, orderFamilies } from "./planningOrders";
import { terrainName, terrainTheme, visualMap, type MapPoint, type VisualMapArea, visualHexGrid } from "./visualMap";
import { groundHeight, Landmark } from "./Landmark";
import { TerrainPatterns } from "./TerrainPatterns";
import { FaceDownIcon, FeatureIcon, OrderIcon, UnitIcon } from "./icons";
import { getAreaHighlight, isActionSpotlightActive, isAdvanceInteraction, isUnitAssignedToAdvance, isUnitSelected, projectedAdvanceUnits, type InteractionMode } from "./interaction";
import { orderLabel, orderModifierLabel, unitLabel } from "./labels";
import { buildVisualAreasFromDraft, type MapEditorDraft } from "./mapDraft";

export const showRegionNamesStorageKey = "tabletop-region-names";

const defaultCamera = { zoom: 0.94, pan: { x: -20, y: 120 } };
// The sea reaches past the view box so wide or tall windows have no visible letterbox.
const seaBounds = { x: -visualMap.width, y: -visualMap.height, width: visualMap.width * 3, height: visualMap.height * 3 };

export type RegionNameMode = "off" | "three" | "important" | "empty" | "abbreviated" | "full";

const regionNameModeOptions: Array<{ value: RegionNameMode; label: string }> = [
  { value: "off", label: "Off" },
  { value: "three", label: "Three letter" },
  { value: "important", label: "Only important" },
  { value: "empty", label: "Only empty" },
  { value: "abbreviated", label: "Abbreviated" },
  { value: "full", label: "Full" }
];

type BoardProps = {
  boardStyle: BoardStyle;
  placement: Placement;
  carryTile: string;
  /** The player whose holdings are being looked at. */
  focusPlayer: PlayerKey | null;
  onBoardStyleChange: (style: BoardStyle) => void;
  currentPlayerKey?: PlayerKey;
  interaction: InteractionMode;
  localOrders: Record<string, Order>;
  localOrderPositions: Record<string, MapPoint>;
  mapDraft: MapEditorDraft;
  orderCursorPreview: boolean;
  patternOpacity: number;
  playerId: string;
  regionBorderWidth: number;
  regionNoise: number;
  regionNameMode: RegionNameMode;
  selectedOrder: Order | null;
  strongRegionBorders: boolean;
  state: GameState;
  selectedArea: string;
  onDismissOrderPicker: () => void;
  onPatternOpacityChange: (opacity: number) => void;
  onOrderCursorPreviewChange: (enabled: boolean) => void;
  /** Territories the carried token may land on, while one is carried. */
  carryLegal?: string[];
  carryOver: string;
  /** What the carried piece would do there. */
  carryNote?: CarryHint;
  onDigIn: (areaId: string) => void;
  onLiftOrder: (event: ReactPointerEvent, areaId: string) => void;
  onLiftUnit: (event: ReactPointerEvent, from: string, unit: Unit, index: number, spot: UnitSpot) => void;
  onPlaceOrder: (areaId: string, order: Order, position?: MapPoint) => void;
  onRegionBorderWidthChange: (width: number) => void;
  onRegionNameModeChange: (mode: RegionNameMode) => void;
  onRegionNoiseChange: (intensity: number) => void;
  onFlipLocalOrder: (areaId: string) => void;
  onSelect: (area: string) => void;
  onSelectOrder: (order: Order | null) => void;
  onStrongRegionBordersChange: (enabled: boolean) => void;
  onUnitSelect: (areaId: string, unit: Unit, index: number) => void;
};

type MapControlsProps = {
  boardStyle: BoardStyle;
  onBoardStyleChange: (style: BoardStyle) => void;
  canFocus: boolean;
  patternOpacity: number;
  regionBorderWidth: number;
  regionNoise: number;
  regionNameMode: RegionNameMode;
  orderCursorPreview: boolean;
  strongRegionBorders: boolean;
  onFocus: () => void;
  onOrderCursorPreviewChange: (enabled: boolean) => void;
  onPatternOpacityChange: (opacity: number) => void;
  onRegionBorderWidthChange: (width: number) => void;
  onRegionNameModeChange: (mode: RegionNameMode) => void;
  onRegionNoiseChange: (intensity: number) => void;
  onResetView: () => void;
  onStrongRegionBordersChange: (enabled: boolean) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
};

type MapPiecesLayerProps = {
  boardStyle: BoardStyle;
  placement: Placement;
  currentPlayerKey?: PlayerKey;
  interaction: InteractionMode;
  localOrders: Record<string, Order>;
  localOrderPositions: Record<string, MapPoint>;
  regionNameMode: RegionNameMode;
  state: GameState;
  visualAreas: VisualMapArea[];
  onOpenOrderMenu: (areaId: string) => void;
  onLiftOrder: (event: ReactPointerEvent, areaId: string) => void;
  onLiftUnit: (event: ReactPointerEvent, from: string, unit: Unit, index: number, spot: UnitSpot) => void;
  onFlipLocalOrder: (areaId: string) => void;
  onUnitSelect: (areaId: string, unit: Unit, index: number) => void;
  selectedOrder: Order | null;
  focusPlayer: PlayerKey | null;
  onDigIn: (areaId: string) => void;
};

type MapRegionPiecesProps = Omit<MapPiecesLayerProps, "visualAreas"> & {
  region: VisualMapArea;
};

export function Board({ onDigIn, boardStyle, placement, carryTile, focusPlayer, onBoardStyleChange, currentPlayerKey, interaction, localOrders, localOrderPositions, mapDraft, orderCursorPreview, patternOpacity, playerId, regionBorderWidth, regionNoise, regionNameMode, selectedOrder, strongRegionBorders, state, selectedArea, carryLegal, carryOver, carryNote, onDismissOrderPicker, onLiftOrder, onLiftUnit, onOrderCursorPreviewChange, onPatternOpacityChange, onPlaceOrder, onRegionBorderWidthChange, onRegionNameModeChange, onRegionNoiseChange, onFlipLocalOrder, onSelect, onSelectOrder, onStrongRegionBordersChange, onUnitSelect }: BoardProps) {
  const [zoom, setZoom] = useState(defaultCamera.zoom);
  const [pan, setPan] = useState(defaultCamera.pan);
  const [dragStart, setDragStart] = useState<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [hoveredArea, setHoveredArea] = useState("");
  const draggedMap = useRef(false);
  const [cursorPoint, setCursorPoint] = useState<MapPoint | null>(null);
  const visualAreas = useMemo(() => buildVisualAreasFromDraft(mapDraft), [mapDraft]);
  const boardVisualAreasById = useMemo(() => Object.fromEntries(visualAreas.map((area) => [area.id, area])) as Record<string, VisualMapArea>, [visualAreas]);
  const selectedRegion = selectedArea ? boardVisualAreasById[selectedArea] : undefined;
  const hoveredRegion = hoveredArea ? boardVisualAreasById[hoveredArea] : undefined;
  // While a piece is carried, the name follows it rather than the pointer, which a finger can offset.
  const namedRegion = boardVisualAreasById[carryOver] ?? hoveredRegion;
  const planningTargets = getLegalOrderPlacements(state, playerId).map((placement) => placement.area);
  const noiseScale = regionNoise / 100;
  const spotlightActive = isActionSpotlightActive(state, interaction);
  const boardRef = useRef<HTMLDivElement>(null);
  usePieceMotion(boardRef, state.units);
  const resetView = () => {
    setZoom(defaultCamera.zoom);
    setPan(defaultCamera.pan);
  };
  const clampPan = (nextPan: { x: number; y: number }, nextZoom = zoom) => {
    const slack = 180;
    return {
      x: Math.min(slack, Math.max(1200 - visualMap.width * nextZoom - slack, nextPan.x)),
      y: Math.min(slack, Math.max(900 - visualMap.height * nextZoom - slack, nextPan.y))
    };
  };

  function focusSelected() {
    if (!selectedRegion) return;
    const [x, y] = selectedRegion.label;
    setZoom(1.45);
    setPan({ x: 600 - x * 1.45, y: 430 - y * 1.45 });
  }

  function mapPointFromSvgEvent(event: { clientX: number; clientY: number }, svg: SVGSVGElement): MapPoint {
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const screenMatrix = svg.getScreenCTM();
    if (!screenMatrix) return [0, 0];
    const transformed = point.matrixTransform(screenMatrix.inverse());
    return [(transformed.x - pan.x) / zoom, (transformed.y - pan.y) / zoom];
  }

  return (
    <div
      ref={boardRef}
      className={`board-engine ground-${boardStyle.ground} lines-${boardStyle.tileLines} highlight-${boardStyle.highlight} owners-${boardStyle.owners} ${focusPlayer ? "focusing" : ""}`}
      style={{
        "--terrain-opacity": patternOpacity / 100,
        "--region-outline-width": regionBorderWidth
      } as CSSProperties}
    >
      <div className="board-topbar">
        <div>
          {namedRegion && (
            <strong className="area-name">
              {carryNote && boardVisualAreasById[carryOver] && <DropHint hint={carryNote} />}
              {regionDisplayName(namedRegion, state)}
            </strong>
          )}
        </div>
        <MapControls
          boardStyle={boardStyle}
          onBoardStyleChange={onBoardStyleChange}
          canFocus={!!selectedRegion}
          patternOpacity={patternOpacity}
          regionBorderWidth={regionBorderWidth}
          regionNoise={regionNoise}
          regionNameMode={regionNameMode}
          orderCursorPreview={orderCursorPreview}
          strongRegionBorders={strongRegionBorders}
          onFocus={focusSelected}
          onOrderCursorPreviewChange={onOrderCursorPreviewChange}
          onPatternOpacityChange={onPatternOpacityChange}
          onRegionBorderWidthChange={onRegionBorderWidthChange}
          onRegionNameModeChange={onRegionNameModeChange}
          onRegionNoiseChange={onRegionNoiseChange}
          onResetView={resetView}
          onStrongRegionBordersChange={onStrongRegionBordersChange}
          onZoomIn={() => setZoom((value) => Math.min(1.8, value + 0.16))}
          onZoomOut={() => setZoom((value) => Math.max(0.62, value - 0.16))}
        />
      </div>

      <svg
        aria-label={gameBundle.ui.boardAriaLabel}
        className="map-svg"
        role="application"
        onClickCapture={(event) => {
          // Releasing after a pan is not a click on the territory underneath.
          if (draggedMap.current) event.stopPropagation();
          draggedMap.current = false;
        }}
        onClick={onDismissOrderPicker}
        onContextMenu={(event) => {
          if (event.target === event.currentTarget || (event.target as Element).classList.contains("map-ocean")) {
            event.preventDefault();
            onSelectOrder(null);
            onDismissOrderPicker();
          }
        }}
        viewBox={visualMap.viewBox}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          draggedMap.current = false;
          setDragStart({ x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y });
        }}
        onPointerMove={(event) => {
          if (selectedOrder && orderCursorPreview) setCursorPoint(mapPointFromSvgEvent(event, event.currentTarget));
          if (!dragStart) return;
          const [dx, dy] = [event.clientX - dragStart.x, event.clientY - dragStart.y];
          if (!draggedMap.current && Math.hypot(dx, dy) < 6) return;
          draggedMap.current = true;
          const scale = event.currentTarget.getScreenCTM()?.a || 1;
          setPan(clampPan({ x: dragStart.panX + dx / scale, y: dragStart.panY + dy / scale }));
        }}
        onPointerLeave={() => {
          setDragStart(null);
          setCursorPoint(null);
        }}
        onPointerUp={() => setDragStart(null)}
      >
        <defs>
          <radialGradient id="boxwood" cx="38%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#f6e2b8" />
            <stop offset="100%" stopColor="#c29a5e" />
          </radialGradient>
          <radialGradient id="mapLight" cx="47%" cy="42%" r="70%">
            <stop offset="0%" stopColor="#f2c878" stopOpacity="0.42" />
            <stop offset="58%" stopColor="#20333a" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.56" />
          </radialGradient>
          <filter id="regionShadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="10" stdDeviation="10" floodColor="#050505" floodOpacity="0.38" />
          </filter>
          <pattern id="terrainLines" width="24" height="24" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
            <path d="M 0 0 L 0 24" stroke="rgba(255,255,255,.11)" strokeWidth="2" />
          </pattern>
          <TerrainPatterns />
        </defs>

        <rect className="map-ocean" {...seaBounds} />
        <g className="map-camera" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}>
          <g className="route-lines">
            {visualAreas.flatMap((region) => (state.areas[region.id]?.adjacent ?? [])
              .filter((target) => region.id < target && boardVisualAreasById[target])
              .map((target) => {
                const next = boardVisualAreasById[target];
                return <line key={`${region.id}-${target}`} x1={region.orderSlot[0]} y1={region.orderSlot[1]} x2={next.orderSlot[0]} y2={next.orderSlot[1]} />;
              }))}
          </g>
          <g className={`regions ${strongRegionBorders ? "strong-borders" : ""}`} filter="url(#regionShadow)">
            {[...visualAreas].sort((a, b) => elevation(a) - elevation(b)).map((region) => {
              const area = state.areas[region.id];
              const texture = terrainTheme[region.terrain]?.texture ?? "none";
              const height = boardStyle.height === "on" ? elevation(region) : 0;
              const painted = boardStyle.ground === "painted" && region.type !== "sea";
              const isCustomRegion = !area;
              const units = area ? projectedAdvanceUnits(state, interaction, region.id) : [];
              const owner = state.control[region.id] ?? units[0]?.playerKey;
              const order = localOrders[region.id] ?? state.orders[region.id];
              const isSelected = selectedArea === region.id;
              const isHovered = hoveredRegion?.id === region.id;
              const isAdvanceOrigin = isAdvanceInteraction(interaction) && interaction.selectedUnits.length > 0 && interaction.from === region.id;
              const highlight = area ? (state.combat?.area === region.id ? "combat-target" : getAreaHighlight(state, playerId, interaction, region.id)) : "";
              const isDragLegal = !!carryLegal?.includes(region.id);
              const isDimmed = spotlightActive && area && !highlight && !isSelected && !isHovered && !isDragLegal;
              const isDropTarget = carryOver === region.id;
              const isLocalOrder = !!localOrders[region.id] && state.phase === "planning";
              const isHiddenOrder = !!order && state.phase === "planning" && !isLocalOrder && !units.some((unit) => unit.playerKey === currentPlayerKey);
              const tooltip = area ? `${areaTooltip(area, units, order, owner, isHiddenOrder)}\nTerrain: ${terrainName(region.terrain)}` : regionDisplayName(region, state);
              const ownership = !area || !owner ? "" : owner === focusPlayer ? "owned focus-owned" : "owned";
              return (
                <g
                  key={region.id}
                  aria-label={tooltip}
                  className={`territory ${region.type} texture-${texture} ${height > 0 ? "raised" : height < 0 ? "sunk" : ""} ${isCustomRegion ? "custom" : ""} ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""} ${isAdvanceOrigin ? "advance-origin" : ""} ${isDimmed ? "dimmed" : ""} ${highlight} ${isDragLegal ? "drag-legal" : ""} ${isDropTarget ? "drop-target" : ""} ${ownership}`}
                  data-area={region.id}
                  style={{
                    "--region-base": climateRegionColor(region),
                    ...(owner && { "--owner": playerTheme[owner].color }),
                    "--region-color-filter": `hue-rotate(${Math.round(region.colorNoise.hue * noiseScale * 0.45)}deg) saturate(${Math.max(65, Math.round(100 + region.colorNoise.saturation * noiseScale * 0.55))}%) brightness(${Math.max(74, Math.round(100 + region.colorNoise.lightness * noiseScale * 0.65))}%)`,
                    "--region-texture-opacity": climateTextureOpacity(region, patternOpacity),
                    "--terrain-fill": painted && texture !== "none" ? `url(#${texture}Paint)` : terrainTextureFill(region)
                  } as CSSProperties}
                  role={area ? "button" : "img"}
                  tabIndex={area ? 0 : undefined}
                  onBlur={() => setHoveredArea((current) => current === region.id ? "" : current)}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (area && selectedOrder && state.phase === "planning" && planningTargets.includes(region.id)) {
                      const clicked = (event.target as Element).getAttribute("points");
                      onPlaceOrder(region.id, selectedOrder, clicked ? tileCenter(clicked) : undefined);
                      return;
                    }
                    if (area) onSelect(region.id);
                  }}
                  onFocus={() => setHoveredArea(region.id)}
                  onKeyDown={(event) => {
                    if (area && (event.key === "Enter" || event.key === " ")) onSelect(region.id);
                  }}
                  onPointerEnter={() => setHoveredArea(region.id)}
                  onPointerLeave={() => setHoveredArea((current) => current === region.id ? "" : current)}
                >
                  <title>{tooltip}</title>
                  {/* The side of the slab, seen below the edges of raised ground. */}
                  {height > 0 && region.tiles.map((points, index) => (
                    <polygon key={`${region.id}-side-${index}`} className="territory-side" points={points} />
                  ))}
                  {region.tiles.map((points, index) => (
                    <polygon key={`${region.id}-border-${index}`} className="territory-border" points={points} />
                  ))}
                  {region.tiles.map((points, index) => (
                    <polygon key={`${region.id}-tile-${index}`} className="territory-tile" points={points} />
                  ))}
                  {region.tiles.map((points, index) => (
                    // Paint and waves cover every tile; grain sits in a patch here and there.
                    painted || region.type === "sea" || index % 3 !== 0
                      ? <polygon key={`${region.id}-texture-${index}`} className="terrain-texture" points={points} mask={painted || region.type === "sea" ? undefined : "url(#softPatch)"} />
                      : null
                  ))}
                  {height < 0 && regionBoundaryLines(region).map((line, index) => {
                    const inner = insetLine(line, region.tiles);
                    // Only the upper banks cast a shadow onto sunken ground.
                    return inner.y1 + inner.y2 > line[0][1] + line[1][1] + 1 ? <line key={`${region.id}-bank-${index}`} className="bank-shadow" {...inner} /> : null;
                  })}
                  {boardStyle.landmarks === "on" && region.type === "land" && <Landmark texture={texture} {...landmarkSpot(region)} />}
                  {ownership && region.tiles.map((points, index) => (
                    <polygon key={`${region.id}-owner-${index}`} className="owner-tint" points={points} />
                  ))}
                  {ownership && regionBoundaryLines(region).map((line, index) => (
                    <line key={`${region.id}-owner-edge-${index}`} className="owner-edge" {...insetLine(line, region.tiles)} />
                  ))}
                  {(strongRegionBorders || boardStyle.tileLines !== "full") && regionBoundaryLines(region).map((line, index) => (
                    <line
                      key={`${region.id}-outline-${index}`}
                      className={`region-outline ${isSeaSeaBoundary(region, line, visualAreas) ? "sea-sea" : "default"}`}
                      x1={line[0][0]}
                      y1={line[0][1]}
                      x2={line[1][0]}
                      y2={line[1][1]}
                    />
                  ))}
                </g>
              );
            })}
          </g>
          {carryTile && <polygon className="drop-tile" points={carryTile} />}
          <MapPiecesLayer
            onDigIn={onDigIn}
            focusPlayer={focusPlayer}
            boardStyle={boardStyle}
            placement={placement}
            currentPlayerKey={currentPlayerKey}
            interaction={interaction}
            localOrders={localOrders}
            localOrderPositions={localOrderPositions}
            regionNameMode={regionNameMode}
            state={state}
            visualAreas={visualAreas}
            onOpenOrderMenu={(areaId) => onSelect(areaId)}
            onLiftOrder={onLiftOrder}
            onLiftUnit={onLiftUnit}
            onFlipLocalOrder={onFlipLocalOrder}
            onUnitSelect={onUnitSelect}
            selectedOrder={selectedOrder}
          />
          {state.phase === "planning" && interaction.type === "placingOrder" && interaction.areaId && boardVisualAreasById[interaction.areaId] && (
            <RadialOrderMenu
              currentOrder={localOrders[interaction.areaId]}
              localOrders={localOrders}
              position={boardVisualAreasById[interaction.areaId].orderSlot}
              specialLimit={currentPlayerKey ? specialOrderLimit(state, currentPlayerKey) : 0}
              onChoose={(order) => onPlaceOrder(interaction.areaId!, order)}
              onClose={onDismissOrderPicker}
            />
          )}
          <MapRegionAnchors
            hoveredRegion={state.phase === "planning" ? undefined : hoveredRegion}
            selectedRegion={state.phase === "planning" ? undefined : selectedRegion}
            state={state}
          />
          {selectedOrder && orderCursorPreview && cursorPoint && (
            <g className="cursor-order-preview">
              <SvgOrder local order={selectedOrder} x={cursorPoint[0]} y={cursorPoint[1]} />
            </g>
          )}
        </g>
        <rect className="map-vignette" {...seaBounds} />
      </svg>

      <div className="board-bottombar">
        <span>Drag map to pan</span>
        <span>{selectedOrder ? `Placing ${orderLabel(selectedOrder.kind)}${selectedOrder.special ? " special" : ""}` : state.phase === "planning" ? "Tap a territory to choose its order" : "Drag your pieces to act"}</span>
        <span>{Math.round(zoom * 100)}%</span>
      </div>
    </div>
  );
}

function MapRegionAnchors({ hoveredRegion, selectedRegion, state }: { hoveredRegion?: VisualMapArea; selectedRegion?: VisualMapArea; state: GameState }) {
  const anchors = [
    selectedRegion && { kind: "selected", region: selectedRegion, label: regionDisplayName(selectedRegion, state) },
    hoveredRegion && hoveredRegion.id !== selectedRegion?.id && { kind: "hovered", region: hoveredRegion, label: regionDisplayName(hoveredRegion, state) }
  ].filter((anchor): anchor is { kind: string; region: VisualMapArea; label: string } => !!anchor);
  return (
    <g className="map-region-anchors">
      {anchors.map(({ kind, region, label }) => (
        <g key={`${kind}-${region.id}`} className={`map-region-anchor ${kind}`} transform={`translate(${region.label[0]} ${region.label[1]})`}>
          <rect x="-74" y="-17" width="148" height="28" rx="8" />
          <text y="2">{label}</text>
        </g>
      ))}
    </g>
  );
}

function MapControls({ boardStyle, onBoardStyleChange, canFocus, orderCursorPreview, patternOpacity, regionBorderWidth, regionNoise, regionNameMode, strongRegionBorders, onFocus, onOrderCursorPreviewChange, onPatternOpacityChange, onRegionBorderWidthChange, onRegionNameModeChange, onRegionNoiseChange, onResetView, onStrongRegionBordersChange, onZoomIn, onZoomOut }: MapControlsProps) {
  return (
    <div className="map-controls">
      <button onClick={onZoomOut}>-</button>
      <button onClick={onResetView}>Reset</button>
      <button onClick={onZoomIn}>+</button>
      <button disabled={!canFocus} onClick={onFocus}>Focus</button>
      <details className="map-settings">
        <summary>Map</summary>
        <div className="map-settings-menu">
          {Object.entries(boardStyleOptions).map(([key, option]) => (
            <label key={key}>
              {option.label}
              <select value={boardStyle[key as keyof BoardStyle]} onChange={(event) => onBoardStyleChange({ ...boardStyle, [key]: event.target.value })}>
                {Object.entries(option.choices).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          ))}
          <label>
            Names
            <select value={regionNameMode} onChange={(event) => onRegionNameModeChange(event.target.value as RegionNameMode)}>
              {regionNameModeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <label className="toggle">
            <input checked={strongRegionBorders} onChange={(event) => onStrongRegionBordersChange(event.target.checked)} type="checkbox" />
            Strong borders
          </label>
          <label className="map-slider">
            Border
            <input
              aria-label="Region border width"
              max="10"
              min="2"
              onChange={(event) => onRegionBorderWidthChange(Number(event.target.value))}
              onInput={(event) => onRegionBorderWidthChange(Number(event.currentTarget.value))}
              step="0.2"
              type="range"
              value={regionBorderWidth}
            />
            <span>{regionBorderWidth.toFixed(1)}</span>
          </label>
          <label className="toggle">
            <input checked={orderCursorPreview} onChange={(event) => onOrderCursorPreviewChange(event.target.checked)} type="checkbox" />
            Token follows cursor
          </label>
          <label className="map-slider">
            Pattern
            <input
              aria-label="Pattern opacity"
              max="100"
              min="0"
              onChange={(event) => onPatternOpacityChange(Number(event.target.value))}
              onInput={(event) => onPatternOpacityChange(Number(event.currentTarget.value))}
              type="range"
              value={patternOpacity}
            />
            <span>{patternOpacity}%</span>
          </label>
          <label className="map-slider">
            Noise
            <input
              aria-label="Region color noise intensity"
              max="100"
              min="0"
              onChange={(event) => onRegionNoiseChange(Number(event.target.value))}
              onInput={(event) => onRegionNoiseChange(Number(event.currentTarget.value))}
              type="range"
              value={regionNoise}
            />
            <span>{regionNoise}%</span>
          </label>
        </div>
      </details>
    </div>
  );
}

function MapPiecesLayer({ onDigIn, focusPlayer, boardStyle, placement, currentPlayerKey, interaction, localOrders, localOrderPositions, regionNameMode, state, visualAreas, onOpenOrderMenu, onLiftOrder, onLiftUnit, onFlipLocalOrder, onUnitSelect, selectedOrder }: MapPiecesLayerProps) {
  return (
    <g className="map-pieces">
      {visualAreas.map((region) => (
        <MapRegionPieces
          onDigIn={onDigIn}
          focusPlayer={focusPlayer}
          boardStyle={boardStyle}
          placement={placement}
          key={`${region.id}-pieces`}
          currentPlayerKey={currentPlayerKey}
          interaction={interaction}
          localOrders={localOrders}
          localOrderPositions={localOrderPositions}
          regionNameMode={regionNameMode}
          region={region}
          state={state}
          onOpenOrderMenu={onOpenOrderMenu}
          onLiftOrder={onLiftOrder}
          onLiftUnit={onLiftUnit}
            onFlipLocalOrder={onFlipLocalOrder}
          onUnitSelect={onUnitSelect}
          selectedOrder={selectedOrder}
        />
      ))}
    </g>
  );
}

function MapRegionPieces({ onDigIn, focusPlayer, boardStyle, placement, currentPlayerKey, interaction, localOrders, localOrderPositions, region, regionNameMode, state, onOpenOrderMenu, onLiftOrder, onLiftUnit, onFlipLocalOrder, onUnitSelect, selectedOrder }: MapRegionPiecesProps) {
  const area = state.areas[region.id];
  const units = area ? projectedAdvanceUnits(state, interaction, region.id) : [];
  const owner = area ? state.control[region.id] ?? units[0]?.playerKey : undefined;
  const order = area ? localOrders[region.id] ?? state.orders[region.id] : undefined;
  const isLocalOrder = !!localOrders[region.id] && state.phase === "planning";
  const isHiddenOrder = !!order && state.phase === "planning" && !isLocalOrder && !units.some((unit) => unit.playerKey === currentPlayerKey);
  const label = regionLabel(region, area, units, order, regionNameMode);
  const canPlanHere = state.phase === "planning" && !!currentPlayerKey && units.some((unit) => unit.playerKey === currentPlayerKey);
  const hasIcons = !!area && (area.objective > 0 || area.resourceSites > 0 || area.capacity > 0);
  const restingSpot = hasIcons ? clearOfIcons(region.orderSlot, region.label, region.tiles.map(tileCenter)) : region.orderSlot;
  const orderPosition = placement.orders[region.id] ?? localOrderPositions[region.id] ?? restingSpot;
  // Preferred unit slots first, then every other tile of the territory except the one under its name.
  const spare = region.tiles.map(tileCenter).filter((tile) => Math.hypot(tile[0] - region.label[0], tile[1] - region.label[1]) > 1);
  const unitTiles = area ? layoutUnits(region.id, units, placement.units, [...region.unitSlots, ...spare], order || canPlanHere ? [orderPosition] : []) : [];
  // Any of your own tokens can be slid to another tile of its territory.
  const isMyOrder = !!order && !isHiddenOrder && !state.combat && units.some((unit) => unit.playerKey === currentPlayerKey);
  const isReadyDisrupt = state.phase === "disrupt" && order?.kind === "disrupt" && !!currentPlayerKey && state.pending?.playerKey === currentPlayerKey && units.some((unit) => unit.playerKey === currentPlayerKey);

  return (
    <g data-area={area ? region.id : undefined} style={{ "--playerKey": owner ? playerTheme[owner].color : "#b08b58" } as CSSProperties}>
      {owner && units.length > 0 && <circle className="control-ring" cx={unitTiles[0]?.[0]} cy={unitTiles[0]?.[1]} r="41" />}
      {label && <TerritoryLabel compact={label.compact} label={label.text} position={region.label} />}
      {area && <FeatureIcons area={area} icons={featureIconsNearLabel(area, region)} fallback={[region.label[0], region.label[1] + 24]} />}
      {area && (
        <SvgUnits
          areaId={region.id}
          interaction={interaction}
          units={units}
          slots={unitTiles}
          shape={boardStyle.pieces}
          onDigIn={onDigIn}
          focusPlayer={focusPlayer}
          state={state}
          currentPlayerKey={currentPlayerKey}
          onLiftUnit={onLiftUnit}
          onOpen={() => onOpenOrderMenu(region.id)}
          onUnitSelect={onUnitSelect}
        />
      )}
      {canPlanHere && !order && <OrderAnchorMarker playerKey={currentPlayerKey} position={orderPosition} onOpen={() => onOpenOrderMenu(region.id)} />}
      {order && <SvgOrder hidden={isHiddenOrder} local={isLocalOrder} order={order} x={orderPosition[0]} y={orderPosition[1]} onOpen={isLocalOrder && selectedOrder ? () => onOpenOrderMenu(region.id) : undefined} onFlip={isLocalOrder ? () => onFlipLocalOrder(region.id) : undefined} onLift={isLocalOrder || isReadyDisrupt || isMyOrder ? (event) => onLiftOrder(event, region.id) : undefined} />}
    </g>
  );
}

function DropHint({ hint }: { hint: CarryHint }) {
  const label = `${hint.missing ? "No token left: " : ""}${hint.special ? "special " : ""}${orderLabel(hint.kind)}${hint.detail ? `, strength ${hint.detail}` : ""}`;
  return (
    <i className={`drop-hint ${hint.missing ? "missing" : ""}`} role="img" aria-label={label} title={label}>
      <svg className="order-icon" viewBox="-18 -18 36 36" aria-hidden="true"><OrderIcon kind={hint.kind} special={hint.special} /></svg>
      {hint.detail && <small>{hint.detail}</small>}
    </i>
  );
}

function TerritoryLabel({ compact, label, position }: { compact: boolean; label: string; position: MapPoint }) {
  return (
    <>
      <LabelPlate compact={compact} x={position[0]} y={position[1]} label={label} />
      <text className={`territory-label ${compact ? "compact" : ""}`} x={position[0]} y={position[1]}>{label}</text>
    </>
  );
}

function LabelPlate({ compact, x, y, label }: { compact?: boolean; x: number; y: number; label: string }) {
  const width = compact ? Math.max(42, label.length * 13 + 18) : Math.max(64, label.length * 8 + 18);
  return <rect className={`label-plate ${compact ? "compact" : ""}`} x={x - width / 2} y={y - 17} width={width} height="26" rx="8" />;
}

type RegionLabel = {
  compact: boolean;
  text: string;
};

function regionLabel(region: VisualMapArea, area: Area | undefined, units: Unit[], order: Order | undefined, mode: RegionNameMode): RegionLabel | null {
  const name = regionDisplayName(region, area);
  if (mode === "off") return null;
  if (mode === "three") return { compact: true, text: compactRegionLabel(name) };
  if (mode === "full") return { compact: false, text: name };
  if (mode === "important" && !isImportantRegion(area, units, order, region)) return null;
  if (mode === "empty" && !isEmptyRegion(units, order)) return null;
  return { compact: false, text: region.shortLabel ?? name };
}

function regionDisplayName(region: VisualMapArea, source: GameState | Area | undefined) {
  if (source && "areas" in source) return source.areas[region.id]?.name ?? region.displayName ?? region.id;
  return source?.name ?? region.displayName ?? region.id;
}

function compactRegionLabel(name: string) {
  const words = name
    .replace(/['’]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word && word.toLowerCase() !== "the");
  const [firstWord = name, secondWord] = words;
  const rawCode = secondWord
    ? `${firstWord.slice(0, 2)}${secondWord.slice(0, 1)}`
    : firstWord.slice(0, 3);
  return mergeRepeatedLetters(rawCode.toUpperCase()).padEnd(2, rawCode[0]?.toUpperCase() ?? "?");
}

function mergeRepeatedLetters(label: string) {
  return label.replace(/([A-Z0-9])\1+/g, "$1");
}

function isImportantRegion(area: Area | undefined, units: Unit[], order: Order | undefined, region: VisualMapArea) {
  return !!order || units.length > 0 || !!region.isCustom || !!area?.objective || !!area?.resourceSites || !!area?.capacity;
}

function isEmptyRegion(units: Unit[], order: Order | undefined) {
  return units.length === 0 && !order;
}

function featureIconsNearLabel(area: Area, region: VisualMapArea) {
  const [x, y] = region.label;
  return {
    objective: [x - 34, y + 25] as MapPoint,
    majorObjective: [x - 34, y + 25] as MapPoint,
    resourceSite: [x, y + 25] as MapPoint,
    capacity: [x + (area.resourceSites > 0 ? 34 : 0), y + 25] as MapPoint
  };
}

export function loadRegionNameMode(): RegionNameMode {
  const saved = window.localStorage.getItem(showRegionNamesStorageKey);
  if (saved === "true") return "abbreviated";
  if (saved === "false") return "three";
  return regionNameModeOptions.some((option) => option.value === saved) ? saved as RegionNameMode : "off";
}

type Rgb = [number, number, number];

function climateRegionColor(region: VisualMapArea) {
  const local = stableRegionVariation(region.id);
  const base = hexRgb(terrainTheme[region.terrain]?.color ?? "#7c7c72");
  return rgbCss(adjustRgb(base, local.value, local.saturation));
}

function elevation(region: VisualMapArea) {
  return groundHeight(terrainTheme[region.terrain]?.texture ?? "none");
}

/** The tile farthest from where the pieces, order token and map icons start out. */
function landmarkSpot(region: VisualMapArea) {
  const taken: MapPoint[] = [[region.label[0] - 34, region.label[1] + 24], [region.label[0], region.label[1] + 24], [region.label[0] + 34, region.label[1] + 24], region.orderSlot, ...region.unitSlots.slice(0, 2)];
  const clearance = ([x, y]: MapPoint) => Math.min(...taken.map(([tx, ty]) => Math.hypot(x - tx, y - ty)));
  const [x, y] = region.tiles.map(tileCenter).reduce((best, spot) => clearance(spot) > clearance(best) ? spot : best);
  return { x, y };
}

function climateTextureOpacity(region: VisualMapArea, patternOpacity: number) {
  const base = patternOpacity / 100;
  if (region.type === "sea") return Math.min(0.42, base * 0.55 + 0.1);
  return Math.min(0.78, Math.max(0.22, base + stableRegionVariation(region.id).texture));
}

function terrainTextureFill(region: VisualMapArea) {
  const texture = terrainTheme[region.terrain]?.texture ?? "none";
  return texture === "none" ? "none" : `url(#${texture}Texture)`;
}

function hexRgb(value: string): Rgb {
  const normalized = value.trim().replace(/^#/, "");
  const expanded = normalized.length === 3 ? normalized.split("").map((part) => part + part).join("") : normalized;
  if (!/^[0-9a-f]{6}$/i.test(expanded)) return [124, 124, 114];
  return [Number.parseInt(expanded.slice(0, 2), 16), Number.parseInt(expanded.slice(2, 4), 16), Number.parseInt(expanded.slice(4, 6), 16)];
}

function stableRegionVariation(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return {
    saturation: (hash % 17) - 8,
    texture: ((hash >> 4) % 13 - 6) / 100,
    value: ((hash >> 8) % 19) - 9
  };
}

function adjustRgb(color: Rgb, value: number, saturation: number): Rgb {
  const average = (color[0] + color[1] + color[2]) / 3;
  const sat = 1 + saturation / 100;
  return color.map((channel) => clampColor((average + (channel - average) * sat) + value)) as Rgb;
}

function rgbCss(color: Rgb) {
  return `rgb(${color[0]} ${color[1]} ${color[2]})`;
}

function clampColor(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function regionBoundaryLines(region: VisualMapArea): Array<[MapPoint, MapPoint]> {
  const edges = new Map<string, [MapPoint, MapPoint]>();
  const counts = new Map<string, number>();
  for (const points of region.tiles) {
    const vertices = parsePolygonPoints(points);
    vertices.forEach((start, index) => {
      const end = vertices[(index + 1) % vertices.length];
      const key = edgeKey(start, end);
      counts.set(key, (counts.get(key) ?? 0) + 1);
      edges.set(key, [start, end]);
    });
  }
  return [...edges.entries()].flatMap(([key, edge]) => counts.get(key) === 1 ? [edge] : []);
}

/** Pulls a border edge a little into its own territory, so two neighbours' colours sit side by side. */
function insetLine([start, end]: [MapPoint, MapPoint], tiles: string[], depth = 5) {
  const middle: MapPoint = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
  const centers = tiles.map(tileCenter);
  const home = centers.reduce((best, center) => Math.hypot(center[0] - middle[0], center[1] - middle[1]) < Math.hypot(best[0] - middle[0], best[1] - middle[1]) ? center : best);
  const length = Math.hypot(home[0] - middle[0], home[1] - middle[1]) || 1;
  const [dx, dy] = [(home[0] - middle[0]) / length * depth, (home[1] - middle[1]) / length * depth];
  return { x1: start[0] + dx, y1: start[1] + dy, x2: end[0] + dx, y2: end[1] + dy };
}

function isSeaSeaBoundary(region: VisualMapArea, line: [MapPoint, MapPoint], regions: VisualMapArea[]) {
  if (region.terrain !== "sea") return false;
  const key = edgeKey(line[0], line[1]);
  return regions.some((candidate) => (
    candidate.id !== region.id &&
    candidate.terrain === "sea" &&
    candidate.tiles.some((points) => {
      const vertices = parsePolygonPoints(points);
      return vertices.some((start, index) => edgeKey(start, vertices[(index + 1) % vertices.length]) === key);
    })
  ));
}

function parsePolygonPoints(points: string): MapPoint[] {
  return points.split(" ").map((point) => {
    const [x, y] = point.split(",").map(Number);
    return [x, y] as MapPoint;
  });
}

function edgeKey(a: MapPoint, b: MapPoint) {
  const first = `${a[0]},${a[1]}`;
  const second = `${b[0]},${b[1]}`;
  return first < second ? `${first}|${second}` : `${second}|${first}`;
}

function FeatureIcons({ area, icons, fallback }: { area: Area; icons?: { objective?: MapPoint; majorObjective?: MapPoint; resourceSite?: MapPoint; capacity?: MapPoint }; fallback: MapPoint }) {
  const objective = area.objective === 2 ? icons?.majorObjective : icons?.objective;
  const resourceSite = icons?.resourceSite;
  const capacity = icons?.capacity;
  const resourceSiteCount = Math.min(area.resourceSites, 3);
  const capacityCount = Math.min(area.capacity, 3);
  return (
    <g className="feature-icons">
      {area.objective > 0 && (
        <g className="feature-marker objective-marker" transform={`translate(${objective?.[0] ?? fallback[0] - 28} ${objective?.[1] ?? fallback[1]}) scale(1.35)`}>
          <FeatureIcon kind={area.objective === 2 ? "majorObjective" : "objective"} />
        </g>
      )}
      {Array.from({ length: resourceSiteCount }, (_, index) => (
        <g key={`resourceSite-${index}`} className="feature-marker resourceSite-marker" transform={`translate(${(resourceSite?.[0] ?? fallback[0]) + index * 15 - (resourceSiteCount - 1) * 7.5} ${resourceSite?.[1] ?? fallback[1]})`}>
          <FeatureIcon kind="resourceSite" />
        </g>
      ))}
      {Array.from({ length: capacityCount }, (_, index) => (
        <g key={`capacity-${index}`} className="feature-marker capacity-marker" transform={`translate(${(capacity?.[0] ?? fallback[0] + 26) + index * 15 - (capacityCount - 1) * 7.5} ${capacity?.[1] ?? fallback[1]})`}>
          <FeatureIcon kind="capacity" />
        </g>
      ))}
    </g>
  );
}

function SvgUnits({ onDigIn, focusPlayer, shape, areaId, currentPlayerKey, interaction, state, units, slots, onLiftUnit, onOpen, onUnitSelect }: {
  areaId: string;
  currentPlayerKey?: PlayerKey;
  interaction: InteractionMode;
  state: GameState;
  units: Unit[];
  slots: MapPoint[];
  focusPlayer: PlayerKey | null;
  onDigIn: (areaId: string) => void;
  shape: BoardStyle["pieces"];
  onLiftUnit: (event: ReactPointerEvent, from: string, unit: Unit, index: number, spot: UnitSpot) => void;
  onOpen: () => void;
  onUnitSelect: (areaId: string, unit: Unit, index: number) => void;
}) {
  const isAdvanceSource = (interaction.type === "selectingUnits" || interaction.type === "selectingAdvanceDestination") && interaction.from === areaId;
  const selectedUnits = isAdvanceSource ? interaction.selectedUnits : [];
  const radius = visualHexGrid.hexRadius * { inset: 0.68, fill: 0.88, disc: 0.66 }[shape];
  // Units drafted to march here are shown after the ones already present; remember where each came from.
  const resident = state.units[areaId]?.length ?? 0;
  const arrivals = isAdvanceInteraction(interaction) && interaction.from !== areaId
    ? interaction.moves.filter((move) => move.to === areaId).flatMap((move) => move.units.map((unit) => ({ from: interaction.from, index: unit.index })))
    : [];
  return (
    <g className={`svg-units ${isAdvanceSource ? "expanded" : ""}`}>
      {units.map((unit, index) => {
        const selected = isUnitSelected(selectedUnits, unit.type, index);
        const assigned = isUnitAssignedToAdvance(interaction, areaId, unit.type, index);
        const home = index >= resident ? arrivals[index - resident] : { from: areaId, index };
        const mine = unit.playerKey === currentPlayerKey && !state.combat && !state.winner;
        const liftable = mine && !!home && !assigned;
        const [x, y] = slots[index];
        const peers = slots.filter((_, other) => units[other].type === unit.type && units[other].playerKey === unit.playerKey);
        return (
          <g
            key={`${unit.playerKey}-${unit.type}-${index}`}
            className={`unit-token ${unit.playerKey === focusPlayer ? "focus-owned" : ""} ${isAdvanceSource && !assigned ? "selectable" : ""} ${liftable ? "liftable" : ""} ${selected ? "selected" : ""} ${assigned ? "assigned" : ""} ${index >= resident ? "arriving" : ""}`}
            data-liftable={liftable || undefined}
            data-piece={`${unit.playerKey}:${unit.type}`}
            data-x={x}
            data-y={y}
            onClick={(event) => {
              event.stopPropagation();
              if (isAdvanceSource) {
                if (!assigned) onUnitSelect(areaId, unit, index);
              } else onOpen();
            }}
            onContextMenu={(event) => {
              if (state.phase !== "planning" || unit.playerKey !== currentPlayerKey) return;
              event.preventDefault();
              event.stopPropagation();
              onDigIn(areaId);
            }}
            onPointerDown={(event) => {
              if (liftable) onLiftUnit(event, home.from, unit, home.index, { areaId, at: slots[index], peers });
              else if (isAdvanceSource) event.stopPropagation();
            }}
            style={{ "--playerKey": playerTheme[unit.playerKey].color } as CSSProperties}
          >
            <circle className="unit-hitbox" cx={x} cy={y} r={radius} />
            <PieceBody shape={shape} x={x} y={y} radius={radius} />
            <g className="unit-icon" transform={`translate(${x} ${y}) scale(${radius / 21})`}>
              <UnitIcon type={unit.type} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** A shadow, an edge for thickness and a face, either a hex that fills its tile or a disc. */
function PieceBody({ shape, x, y, radius }: { shape: BoardStyle["pieces"]; x: number; y: number; radius: number }) {
  const layers = [["token-shadow", 7], ["token-edge", 5], ["token-top", 0]] as const;
  return (
    <>
      {layers.map(([className, drop]) => shape !== "disc"
        ? <polygon key={className} className={className} points={hexPoints(x, y + drop, radius)} />
        : <circle key={className} className={className} cx={x} cy={y + drop} r={radius} />)}
    </>
  );
}

function hexPoints(x: number, y: number, radius: number) {
  return Array.from({ length: 6 }, (_, corner) => {
    const angle = Math.PI / 3 * corner - Math.PI / 2;
    return `${x + radius * Math.cos(angle)},${y + radius * Math.sin(angle)}`;
  }).join(" ");
}

function OrderAnchorMarker({ playerKey, position, onOpen }: { playerKey: PlayerKey; position: MapPoint; onOpen: () => void }) {
  return (
    <g className="order-anchor-marker" role="button" aria-label={`Choose order for ${playerTheme[playerKey].label}`} tabIndex={0} transform={`translate(${position[0]} ${position[1]})`} onClick={(event) => { event.stopPropagation(); onOpen(); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(); } }}>
      <circle className="order-anchor-hitbox" r="34" />
      <circle className="order-anchor-disc" r="26" />
      <text y="5">{playerTheme[playerKey].sigil}</text>
    </g>
  );
}

function RadialOrderMenu({ currentOrder, localOrders, position, specialLimit, onChoose, onClose }: { currentOrder?: Order; localOrders: Record<string, Order>; position: MapPoint; specialLimit: number; onChoose: (order: Order) => void; onClose: () => void }) {
  const radius = 72;
  const center: MapPoint = [Math.min(visualMap.width - 94, Math.max(94, position[0])), Math.min(visualMap.height - 94, Math.max(94, position[1]))];
  return (
    <g className="radial-order-menu" role="menu" aria-label="Choose an order" onClick={(event) => event.stopPropagation()}>
      <circle className="radial-menu-backdrop" cx={center[0]} cy={center[1]} r="91" />
      {orderFamilies.map((family) => {
        const radians = family.angle * Math.PI / 180;
        const x = center[0] + Math.cos(radians) * radius;
        const y = center[1] + Math.sin(radians) * radius;
        const available = family.variants.find((variant) => canUseOrder(localOrders, variant.order, specialLimit, currentOrder ? Object.keys(localOrders).find((area) => localOrders[area] === currentOrder) : undefined));
        const order = currentOrder?.kind === family.kind ? currentOrder : available?.order ?? family.variants[0].order;
        const disabled = !available && currentOrder?.kind !== family.kind;
        return (
          <g key={family.kind} className={`radial-order-action ${family.kind} ${disabled ? "disabled" : ""} ${currentOrder?.kind === family.kind ? "current" : ""}`} role="menuitem" aria-disabled={disabled} aria-label={`${family.label}, shortcut ${family.shortcut}`} tabIndex={disabled ? -1 : 0} transform={`translate(${x} ${y})`} onClick={() => { if (!disabled) { onChoose(order); onClose(); } }} onKeyDown={(event) => { if (!disabled && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onChoose(order); onClose(); } }}>
            <title>{family.label} ({family.shortcut})</title>
            <circle r="25" />
            <g className="order-icon"><OrderIcon kind={family.kind} special={order.special} /></g>
            <text className="radial-shortcut" x="18" y="20">{family.shortcut}</text>
          </g>
        );
      })}
      <g className="radial-close" role="button" aria-label="Close order menu" tabIndex={0} transform={`translate(${center[0]} ${center[1]})`} onClick={onClose} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onClose(); }}><circle r="18" /><text y="5">×</text></g>
    </g>
  );
}

function SvgOrder({ hidden, local, order, x, y, onOpen, onFlip, onLift }: { hidden?: boolean; local?: boolean; order: Order; x: number; y: number; onOpen?: () => void; onFlip?: () => void; onLift?: (event: ReactPointerEvent) => void }) {
  return (
    <g
      // A new key replays the set-down animation when the token changes.
      key={`${order.kind}-${!!order.special}`}
      className={`svg-order ${order.kind} ${order.special ? "special" : ""} ${hidden ? "hidden-order" : ""} ${local ? "local-order" : ""} ${onLift ? "liftable" : ""}`}
      data-liftable={onLift ? true : undefined}
      onClick={(event) => {
        if (!onOpen) return;
        event.stopPropagation();
        onOpen();
      }}
      onDoubleClick={(event) => { if (onFlip) { event.stopPropagation(); onFlip(); } }}
      onContextMenu={(event) => { if (onFlip) { event.preventDefault(); event.stopPropagation(); onFlip(); } }}
      onPointerDown={(event) => {
        if (onLift) {
          event.stopPropagation();
          onLift(event);
        } else if (onOpen) event.stopPropagation();
      }}
    >
      <ellipse className="token-shadow" cx={x} cy={y + 8} rx="31" ry="26" />
      <circle className="token-edge" cx={x} cy={y + 4} r="31" />
      <circle className="token-body" cx={x} cy={y} r="31" />
      {hidden ? <FaceDownIcon x={x} y={y} /> : (
        <g className="order-icon" transform={`translate(${x} ${y}) scale(1.3)`}>
          <OrderIcon kind={order.kind} special={order.special} />
        </g>
      )}
      {!hidden && orderModifierLabel(order) && (
        <g className="modifier-badge" transform={`translate(${x + 22} ${y + 22}) scale(1.35)`}>
          <circle r="9" />
          <text y="4">{orderModifierLabel(order)}</text>
        </g>
      )}
    </g>
  );
}

function areaTooltip(area: Area, units: Unit[], order: Order | undefined, controller: PlayerKey | undefined, hiddenOrder: boolean): string {
  const objective = area.objective === 2
    ? gameBundle.ui.features.majorObjective
    : area.objective === 1
      ? gameBundle.ui.features.objective
      : `no ${gameBundle.ui.features.objective.toLowerCase()}`;
  const unitSummary = units.length === 0
    ? "none"
    : units.map((unit) => `${playerTheme[unit.playerKey].label} ${unitLabel(unit.type)}`).join(", ");
  const orderSummary = order
    ? hiddenOrder ? "face-down order" : `${order.special ? "special " : ""}${orderLabel(order.kind)}`
    : "none";
  return [
    area.name,
    `Type: ${area.type}`,
    `Feature: ${objective}`,
    `${gameBundle.ui.features.resource}: ${area.resourceSites}`,
    `${gameBundle.ui.features.capacity}: ${area.capacity}`,
    `Units: ${unitSummary}`,
    `Order: ${orderSummary}`,
    `Controller: ${controller ? playerTheme[controller].label : "none"}`
  ].join("\n");
}
