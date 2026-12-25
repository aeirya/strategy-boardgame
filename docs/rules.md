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

The number of special orders a player may place is 3, 2 or 1, by their place on the special-order track
(places 1–2: three, places 3–4: two, places 5–6: one). The tracks are set from turn order at the start
and do not change yet.

## Using an order

Disrupt, advance and gather orders are used one at a time, in turn order, round and round until none can be used.
An order with nothing it can do is never asked for. Passing drops all your remaining orders of that step.
Defend and support are never "used": they sit on the board and count when a battle reaches them.
All orders are cleared at the end of the round.

### Advance

- Any of the area's units may go, each to any adjacent area it can enter. Units may also stay behind.
- One order may split its units between several areas, but may enter only one area held by an enemy.
  Moving into that area starts a battle.
- Moving into an area without enemies takes control of it.
- The order is used up once the units move.

### Defend

- Adds its number to your side when your area is attacked.
- Only a defend order helps the defender. An advance or support order still waiting on an attacked area
  adds nothing to its defence.
- It stays after an attack is beaten off and can count again in the same round. It is removed if the area is lost.

### Support

- Counts automatically in every battle in an adjacent area, for whichever side the supporting units belong to.
  There is no choosing, so a player cannot back another player.
- Adds the strength of the units that can reach the battle (fleets reach sea and land; other units only land)
  plus the order's number.
- It can support any number of battles in the round.

### Disrupt

- Removes one adjacent enemy order, and is used up with it.
- It cannot remove an advance order, and only the special side removes a defend order.
- Sea areas can disrupt anything next to them; land areas cannot disrupt the sea.
- Disrupting a gather order also gives you 1 resource and takes 1 from its owner (never below 0).

### Gather

- Collect 1, plus 1 per resource site, plus 1 if the order is special.
- Or, on a land objective area, recruit one unit there instead
  (*bundle* costs: infantry 2, cavalry 4, artillery 5), if you can pay and the army limit allows.

## Moving

Units move one area. Fleets move on sea; all others move on land.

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

The attacker adds the units that moved in and the advance number; the defender adds the units there and any\ndefend number. Both add adjacent support. Both then secretly pick a combat card and add it.
Higher total wins; a tie goes to whoever is higher on the combat track. The loser's units in the area are destroyed.
A card is spent once played; the hand returns after its last card.

## Ideas not adopted

Proposals to try or reject; none of this is in the engine.

- **Marches worth holding:** a march gives +1 resource when gathered, or +1 defence to its home.
- **Rotating priority:** move the turn, battle and special-order tracks each round, so the same two players
  do not always have three special orders.
- **Retreats:** a beaten defender moves to an adjacent friendly or empty area instead of being destroyed.
- **Terrain:** ground that changes movement or battle, and peoples at home on it. See `docs/terrain.md`.
- **Choosing support:** a supporter decides whom to back, including another player.

## Not yet in the rules

Retreats, routing and the threat track. See `docs/roadmap.md`.

## Modes

A bundle may define modes with fewer players, areas and order kinds, and forced opening moves
(*bundle*: Three Houses).
