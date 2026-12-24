import { gameBundle, getGameMode, playerKeys, prepareGameModeCommand, standardGameModeId, type GameState, type Order } from "@tabletop/rules";

/** The mode is part of the page URL, so it is fixed for the lifetime of the page. */
const requestedModeId = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("mode");

export const selectedMode = getGameMode(requestedModeId);
export const selectedModeId = selectedMode && requestedModeId ? requestedModeId : standardGameModeId;
export const modePlayerKeys = selectedMode?.playerKeys ?? playerKeys;
export const minPlayers = selectedMode?.minPlayers ?? gameBundle.rules.minPlayers;

export function openMode(modeId: string) {
  const url = new URL(window.location.href);
  if (modeId === standardGameModeId) url.searchParams.delete("mode");
  else url.searchParams.set("mode", modeId);
  url.hash = "";
  window.location.assign(url.toString());
}

/** Orders the current mode forces on this player for the current round, if any. */
export function fixedOrders(state: GameState, playerId: string): Record<string, Order> | null {
  const command = prepareGameModeCommand(state, { type: "placeOrders", playerId, orders: {} }, selectedModeId);
  return command.type === "placeOrders" && Object.keys(command.orders).length > 0 ? command.orders : null;
}
