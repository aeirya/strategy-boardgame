# Terrain: looks now, effects proposed

## Looks (in the game)

Terrains are bundle data (`bundles/eran/map.json`): a colour and a texture. Land textures are soft grain
(tileable noise) shown in a few patches per territory, so the ground reads as material and stays behind the
pieces. The sea keeps drawn waves. Ērān uses

| Terrain | Grain | Where |
|---|---|---|
| Ice | faint pale streaks | White Pass |
| Mountain | broken stone | Ādur's home and march |
| Sunlands (desert) | fine sand | Mihr's side of the middle |
| Riverlands | flat water streaks | Wahrām's home, march and road |
| Gardens | upright grass | Anāhīd's home and march |
| Forest | dark mottling | River Gardens |
| Plateau | rough rock | Xwarrah's seat and the Royal Plateau |
| Steppe | wind-laid streaks | Tištar's home, march and field |
| Crossroads | worn grit | the middle |

Textures also available to bundles: `snow`, `field`.

## Three ways to tell ground apart

Each has a switch under ⚙ on the board.

- **Ground:** painted brush art (default) or the soft grain described above. The paint is generated in
  `apps/web/src/paintedGround.ts`.
- **Landmarks:** one drawing per land territory, on the tile farthest from where pieces start.
- **Height:** mountain, ice and plateau stand as slabs; riverlands and sea lie below a shadowed bank.

## Effects (proposal, not in the engine)

One rule of thumb: each terrain does **one** thing, and each people ignores or profits from one terrain.
Numbers are starting guesses to play-test.

| Terrain | Everyone | At home on it |
|---|---|---|
| Mountain | defender +1 | Ādur: also +1 attacking out of it |
| Sunlands (desert) | attacker −1 into it | Mihr: no penalty |
| Riverlands | gathering +1 | Wahrām: may recruit on any riverland |
| Forest | cavalry counts 1, not 2 | nobody |
| Gardens | none | Anāhīd: support from it +1 |
| Plateau | artillery defends with 1 | Xwarrah: recruits cost 1 less |
| Steppe | none | Tištar: cavalry may move two areas if both are steppe |
| Ice | cavalry and artillery may not attack into it | nobody |

Suggested order of work: first the two that only change battle numbers (mountain, desert), since the
battle preview would show them at once. Movement rules (steppe, ice) need legal-move changes and a smarter
computer player.

In the bundle this would be a small optional block on a terrain, for example
`{ "defence": 1, "attack": 0, "gather": 0 }`, plus a `homeTerrain` on a player. The engine stays free of setting words.

## Open questions

- Should effects be visible on the board, or only in the key and the battle preview?
- Six home terrains for six players is fair only if the effects are close in strength.
