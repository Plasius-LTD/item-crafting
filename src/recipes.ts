import {
  INVENTORY_LIMITS,
  measureInventory,
  type ItemDefinition,
  type StockRow,
  type StockSnapshot,
} from "@plasius/game-inventory";
import type {
  ItemCraftingAccessState,
  ItemCraftingDiscipline,
  WorkshopTier,
} from "./index.js";
import { isWorkshopTier, isItemCraftingDiscipline } from "./discipline.js";

export interface ItemRecipe {
  readonly id: string;
  readonly discipline: ItemCraftingDiscipline;
  readonly minimumTier: WorkshopTier;
  readonly ingredients: readonly StockRow[];
  readonly outputs: readonly StockRow[];
}

export interface RecipeRequest {
  readonly recipeId: string;
  readonly expectedRevision: number;
}

export type RecipeResult =
  | Readonly<{
      ok: false;
      reason:
        | "unknown"
        | "access"
        | "stale"
        | "exhausted"
        | "ingredients"
        | "overflow"
        | "capacity";
    }>
  | Readonly<{
      ok: true;
      inventory: StockSnapshot;
      consumed: readonly StockRow[];
      produced: readonly StockRow[];
    }>;

function check(value: boolean): asserts value {
  if (!value) throw new TypeError("Invalid recipe input");
}

function record<T extends object>(value: T, keys: readonly (keyof T)[]): T {
  check(
    !!value &&
      typeof value === "object" &&
      [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
      Reflect.ownKeys(value).length === keys.length,
  );
  const result = Object.create(null) as T;
  for (const key of keys) {
    const field = Object.getOwnPropertyDescriptor(value, key);
    check(!!field && Object.hasOwn(field, "value"));
    result[key] = field.value;
  }
  return result;
}

function token(value: string) {
  check(
    typeof value === "string" &&
      value.length <= INVENTORY_LIMITS.maxIdLength &&
      /^[a-zA-Z0-9]/.test(value) &&
      !/[^a-zA-Z0-9:._-]/.test(value),
  );
}

const rank: Record<WorkshopTier, number> = { local: 0, guild: 1, academy: 2 };
function rows(
  items: readonly ItemDefinition[],
  input: readonly StockRow[],
  capacity: number,
) {
  const { byType } = measureInventory(items, input, capacity);
  // Inventory combines repeated kinds and drops zero quantities. Recipes require canonical rows.
  check(byType.length === input.length);
  return Object.freeze(
    byType.map(({ kind, quantity }) => Object.freeze({ kind, quantity })),
  );
}

/** One host-admitted craft. Persist the returned stock with an owner/revision compare-and-set. */
export function resolveItemRecipe(
  items: readonly ItemDefinition[],
  recipes: readonly ItemRecipe[],
  access: ItemCraftingAccessState,
  current: StockSnapshot,
  request: RecipeRequest,
): RecipeResult {
  const { owner, revision, capacity, stock } = record(current, [
    "owner",
    "revision",
    "capacity",
    "stock",
  ]);
  const { recipeId, expectedRevision } = record(request, [
    "recipeId",
    "expectedRevision",
  ]);
  const { apprenticeshipReady, discipline, workshopTier } = record(access, [
    "apprenticeshipReady",
    "discipline",
    "workshopTier",
  ]);
  token(owner);
  token(recipeId);
  check(
    Number.isSafeInteger(revision) &&
      revision >= 0 &&
      Number.isSafeInteger(expectedRevision) &&
      expectedRevision >= 0,
  );
  check(
    typeof apprenticeshipReady === "boolean" &&
      isItemCraftingDiscipline(discipline) &&
      isWorkshopTier(workshopTier),
  );
  const balance = new Map(
    rows(items, stock, capacity).map((r) => [r.kind, r.quantity]),
  );
  check(
    Array.isArray(recipes) &&
      recipes.length <= 256 &&
      Object.getPrototypeOf(recipes) === Array.prototype &&
      Reflect.ownKeys(recipes).length === recipes.length + 1,
  );
  const ids = new Set<string>();
  let selected: ItemRecipe | undefined;
  for (let i = 0; i < recipes.length; i++) {
    const entry = Object.getOwnPropertyDescriptor(recipes, i);
    check(!!entry && Object.hasOwn(entry, "value"));
    const recipe = record<ItemRecipe>(entry.value, [
      "id",
      "discipline",
      "minimumTier",
      "ingredients",
      "outputs",
    ]);
    token(recipe.id);
    check(
      !ids.has(recipe.id) &&
        isItemCraftingDiscipline(recipe.discipline) &&
        isWorkshopTier(recipe.minimumTier),
    );
    ids.add(recipe.id);
    const ingredients = rows(items, recipe.ingredients, capacity),
      outputs = rows(items, recipe.outputs, capacity);
    check(ingredients.length > 0 && outputs.length > 0);
    if (recipe.id === recipeId) selected = { ...recipe, ingredients, outputs };
  }
  if (!selected) return { ok: false, reason: "unknown" };
  if (revision !== expectedRevision) return { ok: false, reason: "stale" };
  if (revision === Number.MAX_SAFE_INTEGER)
    return { ok: false, reason: "exhausted" };
  if (
    !apprenticeshipReady ||
    discipline !== selected.discipline ||
    rank[workshopTier] < rank[selected.minimumTier]
  )
    return { ok: false, reason: "access" };
  for (const { kind, quantity } of selected.ingredients) {
    const left = (balance.get(kind) ?? 0) - quantity;
    if (left < 0) return { ok: false, reason: "ingredients" };
    if (left === 0) balance.delete(kind);
    else balance.set(kind, left);
  }
  for (const { kind, quantity } of selected.outputs) {
    const next = (balance.get(kind) ?? 0) + quantity;
    if (next > INVENTORY_LIMITS.maxQuantity)
      return { ok: false, reason: "overflow" };
    balance.set(kind, next);
  }
  const final = measureInventory(
    items,
    Array.from(balance, ([kind, quantity]) => ({ kind, quantity })),
    capacity,
  );
  if (final.overfull) return { ok: false, reason: "capacity" };
  const next = Object.freeze(
    final.byType.map(({ kind, quantity }) => Object.freeze({ kind, quantity })),
  );
  return Object.freeze({
    ok: true as const,
    inventory: Object.freeze({
      owner,
      revision: revision + 1,
      capacity,
      stock: next,
    }),
    consumed: selected.ingredients,
    produced: selected.outputs,
  });
}
