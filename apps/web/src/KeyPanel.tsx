import { gameBundle, type OrderKind, type UnitType } from "@tabletop/rules";
import { HudIcon, type HudIconName } from "./hudIcons";
import { FeatureIcon, OrderIcon, UnitIcon } from "./icons";
import { orderLabel, unitLabel } from "./labels";
import { orderFamilies } from "./planningOrders";

const orderEffects: Record<OrderKind, string> = {
  advance: "move and attack",
  defend: "stronger here",
  support: "helps a battle next door",
  disrupt: "removes an enemy order",
  gather: "collect or recruit"
};

const unitNotes: Record<UnitType, string> = {
  infantry: "strength 1",
  cavalry: "strength 2",
  fleet: "strength 1, sea only",
  artillery: "4 attacking a citadel, else 0"
};

/** What every icon and gesture means, for everything the board no longer spells out. */
export function KeyPanel() {
  const { features } = gameBundle.ui;
  const places = [
    ["majorObjective", `${features.majorObjective}: scores, can recruit`],
    ["objective", `${features.objective}: scores, can recruit`],
    ["resourceSite", `${features.resource}: more when gathering`],
    ["capacity", `${features.capacity}: allows bigger armies`]
  ] as const;
  const hud: Array<[HudIconName, string]> = [
    ["round", "Round"],
    ["coin", `Your ${features.resource.toLowerCase()}`],
    ["check", "Seal your orders"],
    ["march", "Seal the march"],
    ["skip", "Pass (press twice)"],
    ["eye", "Reveal orders"],
    ["play", "Let the computer take this step"]
  ];
  return (
    <details className="panel compact-panel compact-side-panel key-panel">
      <summary className="panel-heading">
        <p className="eyebrow">What the icons mean</p>
        <h2>Key</h2>
      </summary>
      <ul>
        {places.map(([kind, text]) => <li key={kind}><svg className="feature-marker" viewBox="-18 -18 36 36" aria-hidden="true"><FeatureIcon kind={kind} /></svg>{text}</li>)}
      </ul>
      <ul>
        {(Object.keys(unitNotes) as UnitType[]).map((type) => <li key={type}><svg className="unit-icon" viewBox="-18 -18 36 36" aria-hidden="true"><UnitIcon type={type} /></svg>{unitLabel(type)}: {unitNotes[type]}</li>)}
      </ul>
      <ul>
        {orderFamilies.map(({ kind }) => <li key={kind}><svg className="order-icon" viewBox="-18 -18 36 36" aria-hidden="true"><OrderIcon kind={kind} /></svg>{orderLabel(kind)}: {orderEffects[kind]}</li>)}
      </ul>
      <ul>
        {hud.map(([name, text]) => <li key={name}><HudIcon name={name} />{text}</li>)}
      </ul>
      <p>Dots under a player are objectives held; the lit player is to act. ★ counts your special orders.</p>
      <p>Drag tokens to any tile. Double-click or right-click flips an order. Drag an order off the board to remove it. Point at a territory for its name.</p>
    </details>
  );
}
