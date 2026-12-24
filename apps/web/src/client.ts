import type { Command, GameState } from "@tabletop/rules";
import { selectedModeId } from "./gameMode";

/** The static demo keeps games in the browser, so other players cannot join them. */
export const useLocalBackend = import.meta.env.VITE_STATIC_BACKEND === "1" || window.location.hostname.endsWith(".github.io");

const api = `${window.location.protocol}//${window.location.hostname}:3000`;
const wsApi = `${window.location.protocol === "https:" ? "wss" : "ws"}://${window.location.hostname}:3000`;
const sessionStorageKey = "tabletop-session";

export type Session = {
  gameId: string;
  playerId: string;
  modeId: string;
  botEnabled: boolean;
};

export async function createGameRequest() {
  const response = await request(`/games?mode=${encodeURIComponent(selectedModeId)}`, { method: "POST" });
  if (!response.ok) throw new Error("Could not create game.");
  return ((await response.json()) as { gameId: string }).gameId;
}

export async function sendCommand(gameId: string, command: Command) {
  const response = await request(`/games/${encodeURIComponent(gameId)}/commands`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(command)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "Command failed.");
  return result.state as GameState;
}

/** Resolves to null when the server does not know the game. */
export async function loadGame(gameId: string, playerId: string) {
  const response = await request(`/games/${encodeURIComponent(gameId)}?playerId=${encodeURIComponent(playerId)}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Could not load game.");
  return response.json() as Promise<GameState & { modeId: string }>;
}

/** Streams state updates and reconnects until the returned cleanup is called. */
export function watchGame(gameId: string, playerId: string, onState: (state: GameState) => void) {
  let socket: WebSocket;
  let retry = 0;
  let stopped = false;
  const connect = () => {
    socket = new WebSocket(`${wsApi}/games/${encodeURIComponent(gameId)}/ws?playerId=${encodeURIComponent(playerId)}`);
    socket.addEventListener("message", (event) => {
      if (stopped) return;
      const message = JSON.parse(event.data);
      if (message.type === "state") onState(message.state);
    });
    socket.addEventListener("close", () => {
      if (!stopped) retry = window.setTimeout(connect, 2000);
    });
  };
  connect();
  return () => {
    stopped = true;
    window.clearTimeout(retry);
    socket.close();
  };
}

export function loadSession(): Session | null {
  try {
    const session = JSON.parse(window.sessionStorage.getItem(sessionStorageKey) ?? "null") as Session | null;
    return session?.gameId && session.playerId && session.modeId === selectedModeId ? session : null;
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null) {
  if (session) window.sessionStorage.setItem(sessionStorageKey, JSON.stringify(session));
  else window.sessionStorage.removeItem(sessionStorageKey);
}

async function request(path: string, init?: RequestInit) {
  try {
    return await fetch(`${api}${path}`, init);
  } catch {
    throw new Error("The game server is not reachable.");
  }
}
