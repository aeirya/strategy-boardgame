import type { GameState } from "@tabletop/rules";
import type { CSSProperties } from "react";
import { editorHexTiles, mapTerrainTypes, terrainTheme, visualMap, type HexTile, type MapTerrain } from "./visualMap";
import { areaOwnsAnyTile, createDefaultMapEditorDraft, type MapEditorArea, type MapEditorDraft, type MapEditorMode } from "./mapDraft";

export function MapEditor({ draft, state, onClose, onDraftChange }: { draft: MapEditorDraft; state: GameState | null; onClose: () => void; onDraftChange: (draft: MapEditorDraft) => void }) {
  const activeArea = draft.areas[draft.activeAreaId] ?? Object.values(draft.areas)[0];
  const activeAreaId = activeArea.id;
  const officialAreas = visualMap.areas.map((area) => area.id);
  const customAreas = Object.values(draft.areas).filter((area) => area.isCustom).map((area) => area.id);
  const areaOptions = [...officialAreas, ...customAreas].filter((id) => draft.areas[id]);

  function updateActiveArea(update: Partial<MapEditorArea>) {
    onDraftChange({
      ...draft,
      areas: {
        ...draft.areas,
        [activeAreaId]: { ...draft.areas[activeAreaId], ...update }
      }
    });
  }

  function updateNoise(update: Partial<MapEditorArea["colorNoise"]>) {
    updateActiveArea({ colorNoise: { ...activeArea.colorNoise, ...update } });
  }

  function addCustomArea() {
    const index = Object.values(draft.areas).filter((area) => area.isCustom).length + 1;
    const id = nextCustomAreaId(draft);
    const firstGreyHex = editorHexTiles.find((tile) => !draft.tileOwners[tile.key]) ?? editorHexTiles[0];
    const nextArea: MapEditorArea = {
      id,
      colorNoise: { hue: 0, intensity: 18 },
      isCustom: true,
      labelHex: firstGreyHex.key,
      name: `New Land ${index}`,
      terrain: mapTerrainTypes.find((terrain) => terrainTheme[terrain]?.areaType === "land") ?? mapTerrainTypes[0],
      unitHexes: []
    };
    onDraftChange({
      ...draft,
      activeAreaId: id,
      areas: { ...draft.areas, [id]: nextArea }
    });
  }

  function handleHexClick(tile: HexTile) {
    if (draft.mode === "label") {
      updateActiveArea({ labelHex: tile.key });
      return;
    }
    if (draft.mode === "units") {
      const unitHexes = activeArea.unitHexes.includes(tile.key)
        ? activeArea.unitHexes.filter((key) => key !== tile.key)
        : [...activeArea.unitHexes, tile.key];
      updateActiveArea({ unitHexes });
      return;
    }
    const tileOwners = { ...draft.tileOwners };
    if (tileOwners[tile.key] === activeAreaId) delete tileOwners[tile.key];
    else tileOwners[tile.key] = activeAreaId;
    onDraftChange({
      ...draft,
      tileOwners
    });
  }

  function resetDraft() {
    onDraftChange(createDefaultMapEditorDraft());
  }

  return (
    <section className="panel map-editor" aria-label="Map editor">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Visual Map Editor</p>
          <h2>Hex Layout</h2>
        </div>
        <div className="editor-actions">
          <button onClick={resetDraft}>Reset</button>
          <button onClick={onClose}>Close</button>
        </div>
      </div>

      <div className="map-editor-layout">
        <aside className="map-editor-controls">
          <label>
            Region
            <select value={activeAreaId} onChange={(event) => onDraftChange({ ...draft, activeAreaId: event.target.value })}>
              {areaOptions.map((areaId) => (
                <option key={areaId} value={areaId}>{editorAreaName(draft.areas[areaId], state)}</option>
              ))}
            </select>
          </label>
          <button onClick={addCustomArea}>New Land</button>

          <div className="segmented">
            {[
              ["paint", "Hexes"],
              ["label", "Name"],
              ["units", "Units"]
            ].map(([mode, label]) => (
              <button
                key={mode}
                className={draft.mode === mode ? "active" : ""}
                onClick={() => onDraftChange({ ...draft, mode: mode as MapEditorMode })}
              >
                {label}
              </button>
            ))}
          </div>

          <label>
            Name
            <input value={activeArea.name} onChange={(event) => updateActiveArea({ name: event.target.value })} />
          </label>
          <label>
            Terrain
            <select value={activeArea.terrain} onChange={(event) => updateActiveArea({ terrain: event.target.value as MapTerrain })}>
              {mapTerrainTypes.map((terrain) => <option key={terrain} value={terrain}>{terrainLabel(terrain)}</option>)}
            </select>
          </label>
          <label className="map-slider editor-slider">
            Hue
            <input max="45" min="-45" onChange={(event) => updateNoise({ hue: Number(event.target.value) })} type="range" value={activeArea.colorNoise.hue} />
            <span>{activeArea.colorNoise.hue}</span>
          </label>
          <label className="map-slider editor-slider">
            Intensity
            <input max="40" min="0" onChange={(event) => updateNoise({ intensity: Number(event.target.value) })} type="range" value={activeArea.colorNoise.intensity} />
            <span>{activeArea.colorNoise.intensity}</span>
          </label>
          <p className="hint">{editorModeHint(draft.mode)}</p>
        </aside>

        <svg className="map-editor-svg" viewBox="0 0 1200 1040" role="application" aria-label="Editable hex map">
          <rect className="map-ocean editor-ocean" width="1200" height="1040" rx="18" />
          <g className="map-editor-hexes">
            {editorHexTiles.map((tile) => {
              const ownerId = draft.tileOwners[tile.key];
              const owner = ownerId ? draft.areas[ownerId] : undefined;
              const isActiveOwner = ownerId === activeAreaId;
              const isLabelHex = activeArea.labelHex === tile.key;
              const unitIndex = activeArea.unitHexes.indexOf(tile.key);
              return (
                <g key={tile.key} className="map-editor-cell" onClick={() => handleHexClick(tile)}>
                  <polygon
                    className={`map-editor-hex ${owner ? owner.terrain : "out"} ${isActiveOwner ? "active-owner" : ""}`}
                    points={tile.points}
                    style={editorHexStyle(owner)}
                  />
                  {isLabelHex && <circle className="editor-label-marker" cx={tile.center[0]} cy={tile.center[1]} r="14" />}
                  {unitIndex >= 0 && (
                    <g className="editor-unit-marker">
                      <circle cx={tile.center[0]} cy={tile.center[1]} r="13" />
                      <text x={tile.center[0]} y={tile.center[1] + 5}>{unitIndex + 1}</text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
          <g className="map-editor-labels">
            {Object.values(draft.areas).map((area) => {
              const tile = editorHexTiles.find((candidate) => candidate.key === area.labelHex);
              if (!tile || !areaOwnsAnyTile(draft, area.id)) return null;
              return <text key={area.id} x={tile.center[0]} y={tile.center[1]}>{editorAreaName(area, state)}</text>;
            })}
          </g>
        </svg>
      </div>
    </section>
  );
}

function editorAreaName(area: MapEditorArea, state: GameState | null) {
  return area.isCustom ? area.name : state?.areas[area.id]?.name ?? area.name;
}

function editorHexStyle(area?: MapEditorArea): CSSProperties {
  if (!area) return {};
  const brightness = Math.max(72, 100 - Math.round(area.colorNoise.intensity / 2));
  const saturation = 100 + area.colorNoise.intensity;
  return {
    fill: terrainTheme[area.terrain]?.color ?? "#394046",
    "--editor-region-filter": `hue-rotate(${area.colorNoise.hue}deg) saturate(${saturation}%) brightness(${brightness}%)`
  } as CSSProperties;
}

function terrainLabel(terrain: MapTerrain) {
  return terrain[0].toUpperCase() + terrain.slice(1);
}

function editorModeHint(mode: MapEditorMode) {
  if (mode === "label") return "Click a hex to make it the name block for the selected region.";
  if (mode === "units") return "Click hexes in preferred order for dropped units. Click again to remove a slot.";
  return "Click hexes to assign them to the selected region, including grey extension hexes at the bottom.";
}

function nextCustomAreaId(draft: MapEditorDraft) {
  let index = 1;
  while (draft.areas[`l${index}`]) index += 1;
  return `l${index}`;
}
