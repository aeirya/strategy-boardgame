# Task notebook

Postponed on 2026-12-24 so the board and UI could come first.

## Postponed

- [ ] Delete 14 old remote branches (approved). Re-check that each tip still matches the head of its merged PR; skip any that moved.
  - ci/kmanweb-pages-runner
  - feature/iphone-landscape-pwa
  - feature/three-houses-mode-combat-ux
  - fix/compact-in-game-session-toolbar
  - fix/compact-topbar-stats
  - fix/hide-mode-picker-after-start
  - fix/in-game-nav-mode-picker
  - fix/session-toolbar-runtime-freeze
  - fix/simplify-in-game-nav
  - fix/topbar-action-group
  - fix/unified-scroll-topbar
  - refactor/react-game-topbar
  - ui/refine-topbar-stats
  - ui/sidebar-cleanup
- [ ] Finish hosted two-player testing.
  - Done: one hosted game (2 human seats, 4 AI) played to a winner from two browser tabs; most turns used auto-play. Reload after the end restored the result.
  - Left: a battle between the two human players, reload during a battle, and a run in two truly separate browser profiles.

## Noticed while testing, not fixed

- [x] A spectator of a battle between two other players sees "Opponent choosing…".
- [x] In a narrow window the order palette covered the eastern part of the map (the rail replaced it).

## Wooden board (branch ui/wooden-board)

- [x] Pieces slide when they move, drop in when recruited and fade when destroyed.
- [ ] Try the disrupt drag, sounds, and a real touch screen.
- [ ] Carry the wood look and icon style to the radial menu, details drawer, battle cards and lobby.
- [ ] Territory names now show only on hover or tap; check that this is enough.
- [ ] Dead styles for the removed order tray and old top bar can be deleted.

## Known limits, not started

- [ ] Losing units are destroyed; no retreats.
- [ ] Hosted games are lost when the server restarts.
- [ ] AI players pause while the browser that added them is closed.
- [ ] A player's ID is the only thing identifying them to the server.
- [ ] Players plan one after another, not at the same time.

## Rules (branch map/split-territories)

- [x] A defender gets a bonus only from a defend order, as `docs/rules.md` says.
- [ ] Try or reject the proposals under "Ideas not adopted" in `docs/rules.md`.
- [ ] Turn, battle and special-order tracks never change during a game.

## Terrain and tokens (branch map/split-territories)

- [x] Order tokens slide to any tile of their territory. It stays in that browser only.
- [x] A drawn texture per terrain, with ice and desert added.
- [ ] Choose terrain effects from `docs/terrain.md`, then add them to the engine.

## Decisions for the owner

- [ ] Are the recruit prices right?
- [ ] Should the winning score stay at 5?
- [ ] Should the threat track get a rule or be removed?

## Look and map (owner's requests)

- [x] Switch tile lines, highlight, castle icons, unit icons and piece shape from the ⚙ menu.
- [x] Pieces fill their tile and go where they are dropped. The choice stays in that browser only.
- [ ] Pick the default looks, then delete the ones not kept.
- [x] Smaller pieces by default, owner tint and border, and press a player to show their land.
- [x] Order by dragging a unit: onto a neighbour (march or support) or onto a rail token. Right-click a unit
      to defend; in the gather step drag a unit onto the coin or a recruit.
- [ ] Touch screens have no right-click: check long-press on a phone.
- [x] Carrying units over an enemy shows both strengths before combat cards.
- [x] Dragging a unit disrupts too (checked in a set-up position in the in-browser build).
- [x] Split the four large homes, each gaining an empty march (branch map/split-territories).
- [ ] Play it and decide: should marches be worth something? Computer players do march into them.
      (An earlier note said they did not: that trial ran against a server still holding the old map.)
- [ ] Decide whether tile positions should be part of the game (shared, and distance could matter).
