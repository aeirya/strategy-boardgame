# Architecture

Read this together with [`../AGENTS.md`](../AGENTS.md) and [`project-direction.md`](project-direction.md). Those documents explain the project trajectory and why these boundaries are intentional.

## Goal

Keep the engine generic and the game content replaceable without turning the MVP into a plugin framework.

The architecture should optimize for a complete, understandable game first and reusable abstractions second. Generalize when a concrete bundle or repeated implementation demonstrates the need.

## Core vocabulary

The rules engine should use setting-neutral concepts:

- **player**: a participant and their selected configured player key
- **area**: a board location; it may be land, sea, or port
- **unit**: a movable game piece
- **army**: a group of a player's units in one area
- **action/order**: an instruction placed on an area
- **card**: a data-backed game card
- **resource**: a spendable player value
- **track**: ordered or numeric shared state
- **adjacency**: graph connectivity between areas

Theme-specific words should not become engine types merely because the bundled example uses them.

In particular, avoid replacing neutral engine terms with words such as realm, kingdom, dynasty, faction, house, court, or empire. Those may be excellent **bundle/UI labels** but are not universal engine concepts.

## Packages

- `packages/rules` owns deterministic game state, commands, events, legality, and bundle-backed board data.
- `apps/server` owns transport and authoritative game instances.
- `apps/web` owns interaction and presentation.
- `scripts/compile-bundle.mjs` validates human-authored bundle JSON and emits the generated typed bundle consumed by the rules package.

### Web client layout

- `pages.ts` is the entry point; it installs the browser-local backend for the static demo
- `main.tsx` holds app state and wires commands to the UI
- `client.ts` talks to the server, reconnects, and remembers the current session
- `gameMode.ts` reads the selected mode; `bot.ts` plays AI players through ordinary commands
- `Board.tsx`, `panels.tsx`, and `CombatOverlay.tsx` render the game
- `MapEditor.tsx` and `IconDesigner.tsx` are local authoring tools

AI players run in the browser of the person who added them, so they pause while that browser is closed.

## Server and static demo

The normal architecture is server-authoritative. The GitHub Pages version is a browser-local demo adapter because a static host cannot run the Fastify/WebSocket service.

Do not let static mode become a second rules implementation. Both paths should continue to share the same rules package and UI behavior wherever possible.

## Bundle compilation

Bundles stay ordinary JSON. Compilation is allowed to derive data that is tedious or error-prone to author by hand. Today this includes map adjacency from neighboring hex cells and validation of references, connected areas, unit placement, and test fixtures.

The desired pattern is:

```text
human-readable source data -> validation/compilation -> disposable derived runtime data
```

Generated data should not become the hand-edited source of truth.

Do not add a generic extension system until a real second use case requires it.
