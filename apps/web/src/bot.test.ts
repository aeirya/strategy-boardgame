import { createInitialState, decide, playerKeys, reduceEvents, type Command, type GameState } from "@tabletop/rules";
import { describe, expect, it } from "vitest";
import { botId, nextBotCommand, suggestOrders } from "./bot";

function run(state: GameState, command: Command) {
  return reduceEvents(state, decide(state, command));
}

function botGame(count: number) {
  let state = createInitialState("bots", "seed");
  for (const playerKey of playerKeys.slice(0, count)) {
    state = run(state, { type: "join", playerId: botId(playerKey), name: playerKey, playerKey });
    state = run(state, { type: "ready", playerId: botId(playerKey), ready: true });
  }
  return run(state, { type: "start" });
}

describe("AI players", () => {
  it.each([3, 4, 5, 6])("plays a full %i-player game to a winner", (count) => {
    let state = botGame(count);
    for (let step = 0; state.phase !== "complete" || state.combat; step += 1) {
      expect(step).toBeLessThan(2000);
      const command = nextBotCommand(state, botId(playerKeys[0]));
      expect(command, `no command in ${state.phase}`).not.toBeNull();
      state = run(state, command!);
    }
    expect(state.winner).not.toBeNull();
  });

  it("suggests exactly one order for each occupied area", () => {
    const state = botGame(3);
    expect(Object.keys(suggestOrders(state, botId("adur"))).sort()).toEqual(["adurGate", "westernSea"]);
  });
});
