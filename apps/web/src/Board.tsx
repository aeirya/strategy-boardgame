import { specialOrderLimit, getLegalOrderPlacements, playerTheme, gameBundle, type Area, type GameState, type PlayerKey, type Order, type Unit } from "@tabletop/rules";
import { useMemo, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent } from "react";
import { canUseOrder, countOrder, orderFamilies, ordersEqual } from "./planningOrders";
import { terrainTheme, visualMap, type MapPoint, type VisualMapArea } from "./visualMap";
import { FaceDownIcon, FeatureIcon, OrderIcon, UnitIcon } from "./icons";
import { getAreaHighlight, isActionSpotlightActive, isAdvanceInteraction, isUnitAssignedToAdvance, isUnitSelected, projectedAdvanceUnits, type InteractionMode } from "./interaction";
import { orderKinds, orderLabel, orderModifierLabel, unitLabel } from "./labels";
import { buildVisualAreasFromDraft, type MapEditorDraft } from "./mapDraft";

export const showRegionNamesStorageKey = "tabletop-show-region-names";

const defaultCamera = { zoom: 0.94, pan: { x: -20, y: 120 } };
// The sea reaches past the view box so wide or tall windows have no visible letterbox.
const seaBounds = { x: -visualMap.width, y: -visualMap.height, width: visualMap.width * 3, height: visualMap.height * 3 };

const orderTokenPool = orderFamilies.flatMap((family) => family.variants);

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
  onMoveLocalOrder: (from: string, to: string, position?: MapPoint) => void;
  onPlaceOrder: (areaId: string, order: Order, position?: MapPoint) => void;
  onRegionBorderWidthChange: (width: number) => void;
  onRegionNameModeChange: (mode: RegionNameMode) => void;
  onRegionNoiseChange: (intensity: number) => void;
  onRemoveLocalOrder: (areaId: string) => void;
  onSelect: (area: string) => void;
  onSelectOrder: (order: Order | null) => void;
  onStrongRegionBordersChange: (enabled: boolean) => void;
  onUnitSelect: (areaId: string, unit: Unit, index: number) => void;
};

type MapControlsProps = {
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
  currentPlayerKey?: PlayerKey;
  interaction: InteractionMode;
  localOrders: Record<string, Order>;
  localOrderPositions: Record<string, MapPoint>;
  regionNameMode: RegionNameMode;
  state: GameState;
  visualAreas: VisualMapArea[];
  onOpenOrderMenu: (areaId: string) => void;
  onOrderDragStart: (areaId: string, order: Order) => void;
  onRemoveLocalOrder: (areaId: string) => void;
  onUnitSelect: (areaId: string, unit: Unit, index: number) => void;
};

type MapRegionPiecesProps = Omit<MapPiecesLayerProps, "visualAreas"> & {
  region: VisualMapArea;
};

export function Board({ currentPlayerKey, interaction, localOrders, localOrderPositions, mapDraft, orderCursorPreview, patternOpacity, playerId, regionBorderWidth, regionNoise, regionNameMode, selectedOrder, strongRegionBorders, state, selectedArea, onDismissOrderPicker, onMoveLocalOrder, onOrderCursorPreviewChange, onPatternOpacityChange, onPlaceOrder, onRegionBorderWidthChange, onRegionNameModeChange, onRegionNoiseChange, onRemoveLocalOrder, onSelect, onSelectOrder, onStrongRegionBordersChange, onUnitSelect }: BoardProps) {
  const [zoom, setZoom] = useState(defaultCamera.zoom);
  const [pan, setPan] = useState(defaultCamera.pan);
  const [dragStart, setDragStart] = useState<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [draggedOrder, setDraggedOrder] = useState<Order | null>(null);
  const [draggedFrom, setDraggedFrom] = useState("");
  const [dropTarget, setDropTarget] = useState("");
  const [hoveredArea, setHoveredArea] = useState("");
  const draggedMap = useRef(false);
  const [cursorPoint, setCursorPoint] = useState<MapPoint | null>(null);
  const visualAreas = useMemo(() => buildVisualAreasFromDraft(mapDraft), [mapDraft]);
  const boardVisualAreasById = useMemo(() => Object.fromEntries(visualAreas.map((area) => [area.id, area])) as Record<string, VisualMapArea>, [visualAreas]);
  const selectedRegion = selectedArea ? boardVisualAreasById[selectedArea] : undefined;
  const hoveredRegion = hoveredArea ? boardVisualAreasById[hoveredArea] : undefined;
  const planningTargets = getLegalOrderPlacements(state, playerId).map((placement) => placement.area);
  const noiseScale = regionNoise / 100;
  const spotlightActive = isActionSpotlightActive(state, interaction);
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

  function canDropOrder(areaId: string) {
    return state.phase === "planning" && !!draggedOrder && planningTargets.includes(areaId);
  }

  function mapPointFromEvent(event: MouseEvent<SVGGElement> | DragEvent<SVGGElement>): MapPoint {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg) return [0, 0];
    return mapPointFromSvgEvent(event, svg);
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
      className="board-engine"
      style={{
        "--terrain-opacity": patternOpacity / 100,
        "--region-outline-width": regionBorderWidth
      } as CSSProperties}
    >
      <div className="board-topbar">
        <div>
          <p className="eyebrow">Interactive Map</p>
          <strong>{selectedArea ? state.areas[selectedArea].name : "Select a territory"}</strong>
          {hoveredRegion && hoveredRegion.id !== selectedArea && <span>{regionDisplayName(hoveredRegion, state)}</span>}
        </div>
        <MapControls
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
          <pattern id="snowTexture" width="38" height="38" patternUnits="userSpaceOnUse">
            <path d="M8,10 L14,10 M11,7 L11,13 M28,26 L33,30" stroke="rgba(238,248,255,.2)" strokeWidth="2" strokeLinecap="round" />
          </pattern>
          <pattern id="grassTexture" width="34" height="34" patternUnits="userSpaceOnUse">
            <path d="M6,24 C10,17 14,17 18,24 M22,12 C24,8 28,8 30,12" stroke="rgba(239,219,157,.13)" strokeWidth="2" fill="none" strokeLinecap="round" />
          </pattern>
          <pattern id="rockTexture" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M7,24 L15,13 L23,24 Z M24,14 L29,7 L34,14" stroke="rgba(255,222,155,.14)" strokeWidth="2" fill="none" />
          </pattern>
          <pattern id="fieldTexture" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
            <path d="M0,10 L40,10 M0,24 L40,24" stroke="rgba(255,232,166,.13)" strokeWidth="2" />
          </pattern>
          <pattern id="sandTexture" width="42" height="42" patternUnits="userSpaceOnUse">
            <path d="M4,28 C12,22 19,34 28,26 C32,22 36,22 40,24" stroke="rgba(255,224,168,.16)" strokeWidth="2" fill="none" strokeLinecap="round" />
          </pattern>
          <pattern id="waveTexture" width="46" height="32" patternUnits="userSpaceOnUse">
            <path d="M2,11 C8,5 14,17 20,11 S32,17 38,11 M10,25 C16,19 22,31 28,25 S40,31 46,25" stroke="rgba(177,232,248,.18)" strokeWidth="2" fill="none" strokeLinecap="round" />
          </pattern>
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
            {visualAreas.map((region) => {
              const area = state.areas[region.id];
              const isCustomRegion = !area;
              const units = area ? projectedAdvanceUnits(state, interaction, region.id) : [];
              const owner = state.control[region.id] ?? units[0]?.playerKey;
              const order = localOrders[region.id] ?? state.orders[region.id];
              const isSelected = selectedArea === region.id;
              const isHovered = hoveredRegion?.id === region.id;
              const isAdvanceOrigin = isAdvanceInteraction(interaction) && interaction.selectedUnits.length > 0 && interaction.from === region.id;
              const highlight = area ? (state.combat?.area === region.id ? "combat-target" : getAreaHighlight(state, playerId, interaction, region.id)) : "";
              const isDimmed = spotlightActive && area && !highlight && !isSelected && !isHovered;
              const isDragLegal = state.phase === "planning" && !!draggedOrder && planningTargets.includes(region.id);
              const isDropTarget = dropTarget === region.id && canDropOrder(region.id);
              const isLocalOrder = !!localOrders[region.id] && state.phase === "planning";
              const isHiddenOrder = !!order && state.phase === "planning" && !isLocalOrder && !units.some((unit) => unit.playerKey === currentPlayerKey);
              const tooltip = area ? areaTooltip(area, units, order, owner, isHiddenOrder) : regionDisplayName(region, state);
              return (
                <g
                  key={region.id}
                  aria-label={tooltip}
                  className={`territory ${region.type} texture-${terrainTheme[region.terrain]?.texture ?? "none"} ${isCustomRegion ? "custom" : ""} ${isSelected ? "selected" : ""} ${isHovered ? "hovered" : ""} ${isAdvanceOrigin ? "advance-origin" : ""} ${isDimmed ? "dimmed" : ""} ${highlight} ${isDragLegal ? "drag-legal" : ""} ${isDropTarget ? "drop-target" : ""}`}
                  data-area={region.id}
                  style={{
                    "--region-base": climateRegionColor(region),
                    "--region-color-filter": `hue-rotate(${Math.round(region.colorNoise.hue * noiseScale * 0.45)}deg) saturate(${Math.max(65, Math.round(100 + region.colorNoise.saturation * noiseScale * 0.55))}%) brightness(${Math.max(74, Math.round(100 + region.colorNoise.lightness * noiseScale * 0.65))}%)`,
                    "--region-texture-opacity": climateTextureOpacity(region, patternOpacity),
                    "--terrain-fill": terrainTextureFill(region)
                  } as CSSProperties}
                  role={area ? "button" : "img"}
                  tabIndex={area ? 0 : undefined}
                  onBlur={() => setHoveredArea((current) => current === region.id ? "" : current)}
                  onDragEnter={() => {
                    if (area && canDropOrder(region.id)) setDropTarget(region.id);
                  }}
                  onDragLeave={() => {
                    if (dropTarget === region.id) setDropTarget("");
                  }}
                  onDragOver={(event) => {
                    if (!area || !canDropOrder(region.id)) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "copy";
                    setDropTarget(region.id);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const payload = event.dataTransfer.getData("application/json");
                    const order = payload ? safeParseOrder(payload) : draggedOrder;
                    setDropTarget("");
                    setDraggedOrder(null);
                    if (area && order && planningTargets.includes(region.id)) {
                      if (draggedFrom) onMoveLocalOrder(draggedFrom, region.id, mapPointFromEvent(event));
                      else onPlaceOrder(region.id, order, mapPointFromEvent(event));
                    }
                    setDraggedFrom("");
                  }}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (area && selectedOrder && state.phase === "planning" && planningTargets.includes(region.id)) {
                      onPlaceOrder(region.id, selectedOrder, mapPointFromEvent(event));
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
                  {region.tiles.map((points, index) => (
                    <polygon key={`${region.id}-border-${index}`} className="territory-border" points={points} />
                  ))}
                  {region.tiles.map((points, index) => (
                    <polygon key={`${region.id}-tile-${index}`} className="territory-tile" points={points} />
                  ))}
                  {region.tiles.map((points, index) => (
                    <polygon key={`${region.id}-texture-${index}`} className="terrain-texture" points={points} />
                  ))}
                  {strongRegionBorders && regionBoundaryLines(region).map((line, index) => (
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
          <MapPiecesLayer
            currentPlayerKey={currentPlayerKey}
            interaction={interaction}
            localOrders={localOrders}
            localOrderPositions={localOrderPositions}
            regionNameMode={regionNameMode}
            state={state}
            visualAreas={visualAreas}
            onOpenOrderMenu={(areaId) => onSelect(areaId)}
            onOrderDragStart={(areaId, order) => {
              setDraggedFrom(areaId);
              setDraggedOrder(order);
            }}
            onRemoveLocalOrder={onRemoveLocalOrder}
            onUnitSelect={onUnitSelect}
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

      {state.phase === "planning" && (
        <OrderTray
          localOrders={localOrders}
          playerId={playerId}
          selectedOrder={selectedOrder}
          state={state}
          onSelect={onSelectOrder}
          onDragEnd={() => {
            setDraggedOrder(null);
            setDraggedFrom("");
            setDropTarget("");
          }}
          onDragStart={setDraggedOrder}
        />
      )}

      <div className="board-bottombar">
        <span>Drag map to pan</span>
        <span>{selectedOrder ? `Placing ${orderLabel(selectedOrder.kind)}${selectedOrder.special ? " special" : ""}` : state.phase === "planning" ? "Click a highlighted territory to choose its order" : "Click a highlighted territory to act"}</span>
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

function MapControls({ canFocus, orderCursorPreview, patternOpacity, regionBorderWidth, regionNoise, regionNameMode, strongRegionBorders, onFocus, onOrderCursorPreviewChange, onPatternOpacityChange, onRegionBorderWidthChange, onRegionNameModeChange, onRegionNoiseChange, onResetView, onStrongRegionBordersChange, onZoomIn, onZoomOut }: MapControlsProps) {
  return (
    <div className="map-controls">
      <button onClick={onZoomOut}>-</button>
      <button onClick={onResetView}>Reset</button>
      <button onClick={onZoomIn}>+</button>
      <button disabled={!canFocus} onClick={onFocus}>Focus</button>
      <details className="map-settings">
        <summary>Map</summary>
        <div className="map-settings-menu">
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

function MapPiecesLayer({ currentPlayerKey, interaction, localOrders, localOrderPositions, regionNameMode, state, visualAreas, onOpenOrderMenu, onOrderDragStart, onRemoveLocalOrder, onUnitSelect }: MapPiecesLayerProps) {
  return (
    <g className="map-pieces">
      {visualAreas.map((region) => (
        <MapRegionPieces
          key={`${region.id}-pieces`}
          currentPlayerKey={currentPlayerKey}
          interaction={interaction}
          localOrders={localOrders}
          localOrderPositions={localOrderPositions}
          regionNameMode={regionNameMode}
          region={region}
          state={state}
          onOpenOrderMenu={onOpenOrderMenu}
          onOrderDragStart={onOrderDragStart}
          onRemoveLocalOrder={onRemoveLocalOrder}
          onUnitSelect={onUnitSelect}
        />
      ))}
    </g>
  );
}

function MapRegionPieces({ currentPlayerKey, interaction, localOrders, localOrderPositions, region, regionNameMode, state, onOpenOrderMenu, onOrderDragStart, onRemoveLocalOrder, onUnitSelect }: MapRegionPiecesProps) {
  const area = state.areas[region.id];
  const units = area ? projectedAdvanceUnits(state, interaction, region.id) : [];
  const owner = area ? state.control[region.id] ?? units[0]?.playerKey : undefined;
  const order = area ? localOrders[region.id] ?? state.orders[region.id] : undefined;
  const isLocalOrder = !!localOrders[region.id] && state.phase === "planning";
  const isHiddenOrder = !!order && state.phase === "planning" && !isLocalOrder && !units.some((unit) => unit.playerKey === currentPlayerKey);
  const label = regionLabel(region, area, units, order, regionNameMode);
  const orderPosition = localOrderPositions[region.id] ?? region.orderSlot;
  const canPlanHere = state.phase === "planning" && !!currentPlayerKey && units.some((unit) => unit.playerKey === currentPlayerKey);

  return (
    <g style={{ "--playerKey": owner ? playerTheme[owner].color : "#b08b58" } as CSSProperties}>
      {owner && units.length > 0 && <circle className="control-ring" cx={region.unitSlots[0][0]} cy={region.unitSlots[0][1]} r="32" />}
      {label && <TerritoryLabel compact={label.compact} label={label.text} position={region.label} />}
      {area && <FeatureIcons area={area} icons={featureIconsNearLabel(area, region)} fallback={[region.label[0], region.label[1] + 24]} />}
      {area && (
        <SvgUnits
          areaId={region.id}
          interaction={interaction}
          units={units}
          slots={region.unitSlots}
          onUnitSelect={onUnitSelect}
        />
      )}
      {canPlanHere && !order && <OrderAnchorMarker playerKey={currentPlayerKey} position={region.orderSlot} onOpen={() => onOpenOrderMenu(region.id)} />}
      {order && <SvgOrder hidden={isHiddenOrder} local={isLocalOrder} order={order} x={orderPosition[0]} y={orderPosition[1]} onOpen={isLocalOrder ? () => onOpenOrderMenu(region.id) : undefined} onRemove={isLocalOrder ? () => onRemoveLocalOrder(region.id) : undefined} onDragStart={isLocalOrder ? () => onOrderDragStart(region.id, order) : undefined} />}
    </g>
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
  return regionNameModeOptions.some((option) => option.value === saved) ? saved as RegionNameMode : "abbreviated";
}

type Rgb = [number, number, number];

function climateRegionColor(region: VisualMapArea) {
  const local = stableRegionVariation(region.id);
  const base = hexRgb(terrainTheme[region.terrain]?.color ?? "#7c7c72");
  return rgbCss(adjustRgb(base, local.value, local.saturation));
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

function OrderTray({ localOrders, playerId, selectedOrder, state, onDragEnd, onDragStart, onSelect }: {
  localOrders: Record<string, Order>;
  playerId: string;
  selectedOrder: Order | null;
  state: GameState;
  onDragEnd: () => void;
  onDragStart: (order: Order) => void;
  onSelect: (order: Order | null) => void;
}) {
  const player = state.players.find((candidate) => candidate.id === playerId);
  const enabled = !!player && state.pending?.playerKey === player.playerKey;
  const specialLimit = player ? specialOrderLimit(state, player.playerKey) : 0;
  const usedSpecial = Object.values(localOrders).filter((order) => order.special).length;
  return (
    <aside className="order-tray" aria-label="Available order tokens">
      <div className="tray-heading">
        <p className="eyebrow">Orders</p>
        <strong>{usedSpecial}/{specialLimit} special</strong>
      </div>
      <div className="special-meter" aria-label={`${usedSpecial} of ${specialLimit} special orders used`}>
        {Array.from({ length: Math.max(1, specialLimit) }, (_, index) => (
          <span key={index} className={index < usedSpecial ? "used" : ""} />
        ))}
      </div>
      {orderKinds.map((kind) => {
        const normalToken = orderTokenPool.find((token) => token.order.kind === kind && !token.order.special);
        const specialToken = orderTokenPool.find((token) => token.order.kind === kind && token.order.special);
        if (!normalToken) return null;
        const normalUsed = countOrder(localOrders, normalToken.order);
        const normalRemaining = Math.max(0, normalToken.count - normalUsed);
        const normalSelected = ordersEqual(selectedOrder, normalToken.order);
        const normalDisabled = !enabled || normalRemaining <= 0;
        const specialUsed = specialToken ? countOrder(localOrders, specialToken.order) : 0;
        const specialRemaining = specialToken ? Math.max(0, specialToken.count - specialUsed) : 0;
        const specialSelected = ordersEqual(selectedOrder, specialToken?.order);
        const specialBlocked = !!specialToken && usedSpecial >= specialLimit && !specialSelected;
        const specialDisabled = !enabled || !specialToken || specialRemaining <= 0 || specialBlocked;
        return (
          <div key={kind} className="tray-group">
            <span className="tray-group-label">{orderLabel(kind)}</span>
            <div className="tray-token-row">
              <button
                className={`tray-token ${kind} ${normalSelected ? "selected" : ""}`}
                disabled={normalDisabled}
                draggable={!normalDisabled}
                onDragEnd={onDragEnd}
                onDragStart={(event) => {
                  event.dataTransfer.setData("application/json", JSON.stringify(normalToken.order));
                  event.dataTransfer.effectAllowed = "copy";
                  onDragStart(normalToken.order);
                }}
                onClick={() => onSelect(normalSelected ? null : normalToken.order)}
                title={`${orderLabel(kind)}${normalToken.modifier ? ` ${normalToken.modifier}` : ""}: ${normalRemaining} remaining`}
              >
                <span className="tray-token-stack" aria-hidden="true">
                  {Array.from({ length: Math.max(1, normalRemaining) }, (_, index) => (
                    <span key={index} style={{ "--stack-index": index } as CSSProperties} />
                  ))}
                </span>
                <span className="tray-token-art">
                  <svg viewBox="-24 -24 48 48" aria-hidden="true"><OrderIcon kind={kind} /></svg>
                  {normalToken.modifier && <b>{normalToken.modifier}</b>}
                </span>
                <span className="token-meta">
                  <small>x{normalRemaining}</small>
                </span>
              </button>
              {specialToken && (
                <button
                  className={`buffed-option ${specialSelected ? "selected" : ""}`}
                  disabled={specialDisabled}
                  draggable={!specialDisabled}
                  onDragEnd={onDragEnd}
                  onDragStart={(event) => {
                    event.dataTransfer.setData("application/json", JSON.stringify(specialToken.order));
                    event.dataTransfer.effectAllowed = "copy";
                    onDragStart(specialToken.order);
                  }}
                  onClick={() => onSelect(specialSelected ? null : specialToken.order)}
                  title={`Buffed ${orderLabel(kind)}${specialToken.modifier ? ` ${specialToken.modifier}` : ""}: ${specialRemaining} remaining`}
                >
                  <span className="buffed-stack" aria-hidden="true">
                    {Array.from({ length: Math.max(1, specialRemaining) }, (_, index) => (
                      <span key={index} style={{ "--stack-index": index } as CSSProperties} />
                    ))}
                  </span>
                  <svg viewBox="-24 -24 48 48" aria-hidden="true"><OrderIcon kind={kind} special /></svg>
                  {specialToken.modifier && <b>{specialToken.modifier}</b>}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </aside>
  );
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
        <g className="feature-marker objective-marker" transform={`translate(${objective?.[0] ?? fallback[0] - 28} ${objective?.[1] ?? fallback[1]})`}>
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

function SvgUnits({ areaId, interaction, units, slots, onUnitSelect }: {
  areaId: string;
  interaction: InteractionMode;
  units: Unit[];
  slots: MapPoint[];
  onUnitSelect: (areaId: string, unit: Unit, index: number) => void;
}) {
  const isAdvanceSource = (interaction.type === "selectingUnits" || interaction.type === "selectingAdvanceDestination") && interaction.from === areaId;
  const selectedUnits = isAdvanceSource ? interaction.selectedUnits : [];
  const radius = isAdvanceSource ? 24 : 16;
  const [centerX, centerY] = slots[0];
  return (
    <g className={`svg-units ${isAdvanceSource ? "expanded" : ""}`}>
      {units.map((unit, index) => {
        const selected = isUnitSelected(selectedUnits, unit.type, index);
        const assigned = isUnitAssignedToAdvance(interaction, areaId, unit.type, index);
        // Small areas have few slots: fan extra units out instead of stacking them exactly.
        const overflow = Math.floor(index / slots.length);
        const slot: MapPoint = [slots[index % slots.length][0], slots[index % slots.length][1] - overflow * 28];
        const x = isAdvanceSource
          ? centerX + Math.cos((Math.PI * 2 * index) / Math.max(units.length, 1) - Math.PI / 2) * 56
          : slot[0];
        const y = isAdvanceSource
          ? centerY + Math.sin((Math.PI * 2 * index) / Math.max(units.length, 1) - Math.PI / 2) * 42 - (selected ? 16 : 0)
          : slot[1];
        return (
          <g
            key={`${unit.playerKey}-${unit.type}-${index}`}
            className={`unit-token ${isAdvanceSource && !assigned ? "selectable" : ""} ${selected ? "selected" : ""} ${assigned ? "assigned" : ""}`}
            onClick={(event) => {
              if (!isAdvanceSource || assigned) return;
              event.stopPropagation();
              onUnitSelect(areaId, unit, index);
            }}
            onPointerDown={(event) => {
              if (isAdvanceSource) event.stopPropagation();
            }}
            style={{ "--playerKey": playerTheme[unit.playerKey].color } as CSSProperties}
          >
            <circle className="unit-hitbox" cx={x} cy={y} r={radius + 11} />
            <circle cx={x} cy={y} r={radius} />
            <g className="unit-icon" transform={`translate(${x} ${y}) scale(${radius / 18})`}>
              <UnitIcon type={unit.type} />
            </g>
          </g>
        );
      })}
    </g>
  );
}

function OrderAnchorMarker({ playerKey, position, onOpen }: { playerKey: PlayerKey; position: MapPoint; onOpen: () => void }) {
  return (
    <g className="order-anchor-marker" role="button" aria-label={`Choose order for ${playerTheme[playerKey].label}`} tabIndex={0} transform={`translate(${position[0]} ${position[1]})`} onClick={(event) => { event.stopPropagation(); onOpen(); }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(); } }}>
      <circle className="order-anchor-hitbox" r="25" />
      <circle className="order-anchor-disc" r="14" />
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

function SvgOrder({ hidden, local, order, x, y, onOpen, onRemove, onDragStart }: { hidden?: boolean; local?: boolean; order: Order; x: number; y: number; onOpen?: () => void; onRemove?: () => void; onDragStart?: () => void }) {
  return (
    <g
      className={`svg-order ${order.kind} ${hidden ? "hidden-order" : ""} ${local ? "local-order" : ""}`}
      {...(onDragStart ? { draggable: "true" } : {})}
      onClick={(event) => {
        if (!onOpen) return;
        event.stopPropagation();
        onOpen();
      }}
      onContextMenu={(event) => { if (onRemove) { event.preventDefault(); event.stopPropagation(); onRemove(); } }}
      onDragStart={(event) => { if (onDragStart) { event.dataTransfer.setData("application/json", JSON.stringify(order)); event.dataTransfer.effectAllowed = "move"; onDragStart(); } }}
      onPointerDown={(event) => {
        if (onOpen) event.stopPropagation();
      }}
    >
      <circle cx={x} cy={y} r="24" />
      {hidden ? <FaceDownIcon x={x} y={y} /> : (
        <g className="order-icon" transform={`translate(${x} ${y})`}>
          <OrderIcon kind={order.kind} special={order.special} />
        </g>
      )}
      {!hidden && orderModifierLabel(order) && (
        <g className="modifier-badge" transform={`translate(${x + 17} ${y + 17})`}>
          <circle r="9" />
          <text y="4">{orderModifierLabel(order)}</text>
        </g>
      )}
    </g>
  );
}

function safeParseOrder(payload: string): Order | null {
  try {
    const parsed = JSON.parse(payload) as Partial<Order>;
    return parsed.kind && orderKinds.includes(parsed.kind) ? { kind: parsed.kind, special: !!parsed.special || undefined } : null;
  } catch {
    return null;
  }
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
