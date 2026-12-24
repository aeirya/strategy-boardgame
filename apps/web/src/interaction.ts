import { getLegalGatherActions, getLegalAdvanceActions, getLegalOrderPlacements, getLegalDisruptActions, type Command, type GameState, type PlayerKey, type Unit, type UnitType } from "@tabletop/rules";

export type InteractionMode =
  | { type: "idle" }
  | { type: "placingOrder"; areaId?: string }
  | { type: "selectingDisruptSource" }
  | { type: "selectingDisruptTarget"; from: string }
  | { type: "selectingAdvanceSource" }
  | { type: "selectingUnits"; from: string; selectedUnits: UnitSelection[]; moves: AdvanceDraft[] }
  | { type: "selectingAdvanceDestination"; from: string; selectedUnits: UnitSelection[]; moves: AdvanceDraft[] }
  | { type: "selectingGather"; areaId?: string };

type UnitSelection = {
  type: UnitType;
  index: number;
};

type AdvanceDraft = {
  to: string;
  units: UnitSelection[];
};

export function getOwnOccupiedAreas(state: GameState, playerId: string): string[] {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return [];
  return Object.keys(state.units).filter((area) => hasPlayerKeyUnit(state, area, player.playerKey));
}

export function isTypingTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
}


export function getAreaHighlight(state: GameState, playerId: string, interaction: InteractionMode, areaId: string): string {
  if (interaction.type === "placingOrder" && getLegalOrderPlacements(state, playerId).some((placement) => placement.area === areaId)) return "actionable";
  if (interaction.type === "selectingDisruptSource" && getLegalDisruptActions(state, playerId).some((action) => action.from === areaId)) return "actionable";
  if (interaction.type === "selectingDisruptTarget" && getLegalDisruptActions(state, playerId).some((action) => action.from === interaction.from && action.targets.includes(areaId))) return "targetable";
  if (interaction.type === "selectingAdvanceSource" && getLegalAdvanceActions(state, playerId).some((action) => action.from === areaId && action.destinations.length > 0)) return "actionable";
  if (
    (interaction.type === "selectingUnits" || interaction.type === "selectingAdvanceDestination") &&
    interaction.selectedUnits.length > 0 &&
    getLegalAdvanceDestinationsForDraft(state, playerId, interaction).includes(areaId)
  ) {
    return `${hasEnemyUnitsForPlayer(state, playerId, areaId) ? "combat-target" : "targetable"} advance-destination`;
  }
  if (interaction.type === "selectingGather" && getLegalGatherActions(state, playerId).some((action) => action.area === areaId)) return "actionable";
  return "";
}

export function isActionSpotlightActive(state: GameState, interaction: InteractionMode) {
  if (state.phase === "planning" && interaction.type === "placingOrder") return true;
  if (state.phase === "disrupt" && (interaction.type === "selectingDisruptSource" || interaction.type === "selectingDisruptTarget")) return true;
  if (state.phase === "advance" && (interaction.type === "selectingAdvanceSource" || interaction.type === "selectingUnits" || interaction.type === "selectingAdvanceDestination")) return true;
  if (state.phase === "gather" && interaction.type === "selectingGather") return true;
  return false;
}

function getLegalAdvanceDestinationsForSelection(state: GameState, playerId: string, from: string, selectedUnits: UnitType[]): string[] {
  const action = getLegalAdvanceActions(state, playerId).find((candidate) => candidate.from === from);
  if (!action || selectedUnits.length === 0) return [];
  return action.destinations.filter((destination) => selectedUnits.every((unitType) => action.unitDestinations[unitType]?.includes(destination)));
}

export function getLegalAdvanceDestinationsForDraft(state: GameState, playerId: string, interaction: Extract<InteractionMode, { type: "selectingUnits" | "selectingAdvanceDestination" }>): string[] {
  const selectedUnits = selectedUnitTypes(interaction.selectedUnits);
  const destinations = getLegalAdvanceDestinationsForSelection(state, playerId, interaction.from, selectedUnits);
  const combatDestination = interaction.moves.find((move) => hasEnemyUnitsForPlayer(state, playerId, move.to))?.to;
  return combatDestination
    ? destinations.filter((destination) => destination === combatDestination || !hasEnemyUnitsForPlayer(state, playerId, destination))
    : destinations;
}

export function currentAdvanceSelections(interaction: InteractionMode, from: string): UnitSelection[] {
  if ((interaction.type === "selectingUnits" || interaction.type === "selectingAdvanceDestination") && interaction.from === from) return interaction.selectedUnits;
  return [];
}

export function currentAdvanceMoves(interaction: InteractionMode, from: string): AdvanceDraft[] {
  if ((interaction.type === "selectingUnits" || interaction.type === "selectingAdvanceDestination") && interaction.from === from) return interaction.moves;
  return [];
}

export function toggleSelectedUnit(interaction: InteractionMode, unitType: UnitType, index: number): InteractionMode {
  if (interaction.type !== "selectingUnits" && interaction.type !== "selectingAdvanceDestination") return interaction;
  const selectedIndex = interaction.selectedUnits.findIndex((unit) => unit.type === unitType && unit.index === index);
  const selectedUnits = selectedIndex >= 0
    ? interaction.selectedUnits.filter((_, currentIndex) => currentIndex !== selectedIndex)
    : [...interaction.selectedUnits, { type: unitType, index }];
  return { type: "selectingUnits", from: interaction.from, selectedUnits, moves: interaction.moves };
}

export function selectedUnitTypes(selectedUnits: UnitSelection[]): UnitType[] {
  return selectedUnits.map((unit) => unit.type);
}

export function isUnitSelected(selectedUnits: UnitSelection[], unitType: UnitType, index: number): boolean {
  return selectedUnits.some((unit) => unit.type === unitType && unit.index === index);
}

export function isUnitAssignedToAdvance(interaction: InteractionMode, from: string, unitType: UnitType, index: number): boolean {
  return currentAdvanceMoves(interaction, from).some((move) => move.units.some((unit) => unit.type === unitType && unit.index === index));
}

export function isAdvanceInteraction(interaction: InteractionMode): interaction is Extract<InteractionMode, { type: "selectingUnits" | "selectingAdvanceDestination" }> {
  return interaction.type === "selectingUnits" || interaction.type === "selectingAdvanceDestination";
}

export function projectedAdvanceUnits(state: GameState, interaction: InteractionMode, areaId: string): Unit[] {
  const units = state.units[areaId] ?? [];
  if (!isAdvanceInteraction(interaction) || interaction.from === areaId) return units;
  const sourceUnits = state.units[interaction.from] ?? [];
  const arrivingUnits = interaction.moves
    .filter((move) => move.to === areaId)
    .flatMap((move) => unitsForSelections(sourceUnits, move.units));
  return arrivingUnits.length > 0 ? [...units, ...arrivingUnits] : units;
}

function unitsForSelections(sourceUnits: Unit[], selections: UnitSelection[]): Unit[] {
  return selections.flatMap((selection) => {
    const unit = sourceUnits[selection.index];
    return unit?.type === selection.type ? [unit] : [];
  });
}

function advanceDraftsToMoves(drafts: AdvanceDraft[]): Array<{ to: string; units: UnitType[] }> {
  return drafts.map((draft) => ({ to: draft.to, units: selectedUnitTypes(draft.units) }));
}

export function advanceDraftsToCommand(playerId: string, from: string, drafts: AdvanceDraft[]): Command {
  const moves = advanceDraftsToMoves(drafts);
  if (moves.length === 1) return { type: "advance", playerId, from, to: moves[0].to, units: moves[0].units };
  return { type: "advance", playerId, from, moves };
}

export function hasPlayerKeyUnit(state: GameState, area: string, playerKey: PlayerKey): boolean {
  return state.units[area]?.some((unit) => unit.playerKey === playerKey) ?? false;
}

function hasEnemyUnitsForPlayer(state: GameState, playerId: string, area: string): boolean {
  const player = state.players.find((candidate) => candidate.id === playerId);
  return !!player && (state.units[area] ?? []).some((unit) => unit.playerKey !== player.playerKey);
}

export function firstOccupiedArea(state: GameState | null, playerKey: PlayerKey): string | undefined {
  if (!state) return undefined;
  return Object.keys(state.units).find((area) => hasPlayerKeyUnit(state, area, playerKey));
}
