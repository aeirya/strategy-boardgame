# Game rules

What the engine does today (`packages/rules`). Numbers marked *bundle* come from `bundles/eran/manifest.json`.
If you change a rule, change this file and add or update a test in the same commit.

## Goal

Hold the most objective areas. The first player to control the score target (*bundle*: 5) wins.
After the last round (*bundle*: 10) the player with the most wins. A player left alone on the board also wins.

## Setup

3–6 players (*bundle*). Each starts with the units listed for them, resource (*bundle*: 5) and their own combat cards.

## A round

1. **Planning.** In turn order, each player puts exactly one secret order on every area holding their units.
2. **Reveal.** All orders are turned face up.
3. **Disrupt**, then **Advance**, then **Gather.** Players resolve one order at a time in turn order until none is left.
   A player may pass, which drops all their remaining orders of that kind.
4. **Cleanup.** Army limits are recounted, orders are cleared and the next round begins.

## Orders

Each kind has two plain tokens and one special (starred) side.

| Order | Plain | Special | Effect |
|---|---|---|---|
| Advance | −1 | +1 | Move units to adjacent areas. The number applies to the attack. |
| Defend | +1 | +2 | Adds to the defence of its area. |
| Support | +0 | +1 | Adds this area's units to a battle next door for your side. |
| Disrupt | | | Removes an adjacent enemy order. |
| Gather | | +1 | Collect resource, or recruit. |

The number of special orders a player may place is 3, 2 or 1, by their place on the special-order track.

**Disrupt** cannot remove an advance order, and only the special side removes a defend order.
Sea areas can disrupt anything next to them; land areas cannot disrupt the sea.
Disrupting a gather order moves 1 resource from its owner to you.

**Gather** collects 1, plus 1 per resource site, plus 1 if special. On a land objective area you may recruit
instead (*bundle* costs: infantry 2, cavalry 4, artillery 5).

## Moving

Units move one area. Fleets move on sea; all others move on land.
One advance order may split its units between areas, but may enter only one enemy area.

## Army limit

The capacity of the areas you control limits how many units each of your armies may have.
The limits, largest army first, are in `capacityLimits` in `engine.ts`; every further army may have one unit.
Recruiting or moving may not put you further over the limit.

## Battle

| Unit | Strength |
|---|---|
| Infantry | 1 |
| Cavalry | 2 |
| Fleet | 1 |
| Artillery | 4 when attacking an objective area, otherwise 0 |

Each side adds its units, its order number and adjacent support. Both then secretly pick a combat card and add it.
Higher total wins; a tie goes to whoever is higher on the combat track. The loser's units in the area are destroyed.
A card is spent once played; the hand returns after its last card.

## Not yet in the rules

Retreats, routing and the threat track. See `docs/roadmap.md`.

## Modes

A bundle may define modes with fewer players, areas and order kinds, and forced opening moves
(*bundle*: Three Houses).
