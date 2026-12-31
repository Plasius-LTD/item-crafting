import type { ItemCraftingDiscipline, WorkshopTier } from "./index.js";

export function isItemCraftingDiscipline(
  value: string,
): value is ItemCraftingDiscipline {
  return (
    value === "carpentry" ||
    value === "smithing" ||
    value === "alchemy" ||
    value === "tailoring"
  );
}

export function isWorkshopTier(value: string): value is WorkshopTier {
  return value === "local" || value === "guild" || value === "academy";
}
export const rank: Readonly<Record<WorkshopTier, number>> = Object.freeze({ local: 0, guild: 1, academy: 2 });
