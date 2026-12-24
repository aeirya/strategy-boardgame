import type { Area, GameState } from "@tabletop/rules";
import { editorHexTiles, terrainTheme, visualMap, type MapPoint, type MapTerrain, type VisualMapArea } from "./visualMap";

const mapEditorStorageKey = "tabletop-map-editor-draft-v2";

export type MapEditorMode = "paint" | "label" | "units";

export type MapEditorArea = {
  id: string;
  colorNoise: {
    hue: number;
    intensity: number;
  };
  isCustom: boolean;
  labelHex: string;
  name: string;
  terrain: MapTerrain;
  unitHexes: string[];
};

export type MapEditorDraft = {
  activeAreaId: string;
  areas: Record<string, MapEditorArea>;
  mode: MapEditorMode;
  tileOwners: Record<string, string>;
};

export function createDefaultMapEditorDraft(): MapEditorDraft {
  const areas = Object.fromEntries(visualMap.areas.map((area) => [area.id, {
    id: area.id,
    colorNoise: { hue: area.colorNoise.hue, intensity: Math.round((Math.abs(area.colorNoise.saturation) + Math.abs(area.colorNoise.lightness)) / 2) },
    isCustom: false,
    labelHex: nearestEditorHex(area.label),
    name: humanizeAreaId(area.id),
    terrain: area.terrain,
    unitHexes: area.unitSlots.map(nearestEditorHex)
  } satisfies MapEditorArea]));
  const tileOwners = Object.fromEntries(editorHexTiles.flatMap((tile) => tile.baseAreaId ? [[tile.key, tile.baseAreaId]] : []));
  return {
    activeAreaId: visualMap.areas[0].id,
    areas,
    mode: "paint",
    tileOwners
  };
}

export function loadMapEditorDraft() {
  const fallback = createDefaultMapEditorDraft();
  const saved = window.localStorage.getItem(mapEditorStorageKey);
  if (!saved) return fallback;
  try {
    return { ...fallback, ...JSON.parse(saved) } as MapEditorDraft;
  } catch {
    return fallback;
  }
}

function nearestEditorHex(point: MapPoint) {
  return editorHexTiles.reduce((nearest, tile) => (
    distanceSquared(tile.center, point) < distanceSquared(nearest.center, point) ? tile : nearest
  ), editorHexTiles[0]).key;
}

function distanceSquared(a: MapPoint, b: MapPoint) {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

export function areaOwnsAnyTile(draft: MapEditorDraft, areaId: string) {
  return Object.values(draft.tileOwners).includes(areaId);
}

function humanizeAreaId(id: string) {
  return id.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
}

export function buildEffectiveStateWithMapDraft(state: GameState, draft: MapEditorDraft): GameState {
  const customAreas = Object.fromEntries(Object.values(draft.areas)
    .filter((area) => area.isCustom && areaOwnsAnyTile(draft, area.id))
    .map((area) => [area.id, {
      id: area.id,
      name: area.name,
      type: terrainTheme[area.terrain]?.areaType ?? "land",
      objective: 0,
      resourceSites: 0,
      capacity: 0,
      adjacent: []
    } satisfies Area]));
  if (Object.keys(customAreas).length === 0) return state;

  // Drafted regions are a visual preview: the server does not know them, so they never become legal destinations.
  const areas = { ...state.areas, ...customAreas };
  const units = { ...state.units };
  for (const id of Object.keys(customAreas)) units[id] ??= [];
  return { ...state, areas, units };
}

export function buildVisualAreasFromDraft(draft: MapEditorDraft): VisualMapArea[] {
  const officialAreas = visualMap.areas.map((area) => {
    const edit = draft.areas[area.id];
    if (!edit) return area;
    const ownedTiles = editorHexTiles.filter((tile) => draft.tileOwners[tile.key] === area.id);
    const labelTile = editorHexTiles.find((tile) => tile.key === edit.labelHex);
    const unitSlots = edit.unitHexes
      .map((key) => editorHexTiles.find((tile) => tile.key === key)?.center)
      .filter((point): point is MapPoint => !!point);
    return {
      ...area,
      colorNoise: {
        hue: edit.colorNoise.hue,
        saturation: edit.colorNoise.intensity,
        lightness: -Math.round(edit.colorNoise.intensity / 2)
      },
      label: labelTile?.center ?? area.label,
      terrain: edit.terrain,
      tiles: ownedTiles.length > 0 ? ownedTiles.map((tile) => tile.points) : area.tiles,
      unitSlots: unitSlots.length > 0 ? unitSlots : area.unitSlots
    };
  });
  const customAreas = Object.values(draft.areas)
    .filter((area) => area.isCustom)
    .map((area): VisualMapArea | null => {
      const ownedTiles = editorHexTiles.filter((tile) => draft.tileOwners[tile.key] === area.id);
      const labelTile = editorHexTiles.find((tile) => tile.key === area.labelHex) ?? ownedTiles[0];
      if (!labelTile || ownedTiles.length === 0) return null;
      const unitSlots = area.unitHexes
        .map((key) => editorHexTiles.find((tile) => tile.key === key)?.center)
        .filter((point): point is MapPoint => !!point);
      return {
        id: area.id,
        colorNoise: {
          hue: area.colorNoise.hue,
          saturation: area.colorNoise.intensity,
          lightness: -Math.round(area.colorNoise.intensity / 2)
        },
        displayName: area.name,
        isCustom: true,
        label: labelTile.center,
        orderSlot: labelTile.center,
        shortLabel: area.name,
        terrain: area.terrain,
        type: terrainTheme[area.terrain]?.areaType ?? "land",
        tiles: ownedTiles.map((tile) => tile.points),
        unitSlots: unitSlots.length > 0 ? unitSlots : [labelTile.center]
      };
    })
    .filter((area): area is VisualMapArea => !!area);
  return [...officialAreas, ...customAreas];
}

export function saveMapEditorDraft(draft: MapEditorDraft) {
  const { activeAreaId: _area, mode: _mode, ...content } = draft;
  const { activeAreaId: _defaultArea, mode: _defaultMode, ...defaults } = createDefaultMapEditorDraft();
  // Only store real edits, so an untouched map keeps following the bundle.
  if (JSON.stringify(content) === JSON.stringify(defaults)) window.localStorage.removeItem(mapEditorStorageKey);
  else window.localStorage.setItem(mapEditorStorageKey, JSON.stringify(draft));
}
