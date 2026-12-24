import { gameBundle, type GameState, type Order, type OrderKind, type UnitType } from "@tabletop/rules";
import { selectedMode } from "./gameMode";

export const orderKinds: OrderKind[] = ["advance", "defend", "support", "disrupt", "gather"];

export const unitTypes: UnitType[] = ["infantry", "cavalry", "fleet", "artillery"];

export type BoardIconKind = "majorObjective" | "objective" | "resourceSite" | "capacity" | "initiative" | "combat" | "orders" | "facedown" | "special";

export const boardIconKinds: BoardIconKind[] = ["majorObjective", "objective", "resourceSite", "capacity", "initiative", "combat", "orders", "facedown", "special"];

export function orderLabel(kind: OrderKind): string {
  return selectedMode?.orderLabels?.[kind] ?? kind.replace(/^\w/, (letter) => letter.toUpperCase());
}

export function orderModifierLabel(order: Order): string {
  if (order.kind === "advance") return order.special ? "+1" : "-1";
  if (order.kind === "defend") return order.special ? "+2" : "+1";
  if (order.kind === "support") return order.special ? "+1" : "+0";
  if (order.kind === "gather" && order.special) return "+1";
  return "";
}

export function phaseLabel(phase: GameState["phase"]) {
  return phase.replace(/^\w/, (letter) => letter.toUpperCase());
}

export function unitLabel(type: UnitType) {
  return { infantry: "Infantry", cavalry: "Cavalry", fleet: "Fleet", artillery: "Artillery" }[type];
}

export function boardIconLabel(kind: BoardIconKind) {
  return {
    majorObjective: gameBundle.ui.features.majorObjective,
    objective: gameBundle.ui.features.objective,
    resourceSite: gameBundle.ui.features.resource,
    capacity: gameBundle.ui.features.capacity,
    initiative: gameBundle.ui.tracks.turnOrder,
    combat: gameBundle.ui.tracks.combatOrder,
    orders: gameBundle.ui.tracks.specialOrderOrder,
    facedown: "Face-down Order",
    special: "Special Order Star"
  }[kind];
}
