import { describe, it, expect } from "vitest";
import { resolveItemRecipe, type ItemRecipe } from "../src/index.js";
const items = ["ore", "tool", "wood"].map((kind) => ({
  kind,
  units: 1,
  stackLimit: 2,
}));
const ore = { kind: "ore", quantity: 2 },
  tool = { kind: "tool", quantity: 1 };
const recipe: ItemRecipe = {
  id: "forge",
  discipline: "smithing",
  minimumTier: "guild",
  ingredients: [ore],
  outputs: [tool],
};
const access = {
  discipline: "smithing",
  workshopTier: "academy",
  apprenticeshipReady: true,
} as const;
const stock = { owner: "a", capacity: 1, revision: 7, stock: [ore] };
const request = { recipeId: "forge", expectedRevision: 7 };
const run = (current = stock, recipes = [recipe]) =>
  resolveItemRecipe(items, recipes, access, current, request);
describe("revision-fenced recipe", () => {
  it("uses freed space and settles once after save/rejoin without changing either input", () => {
    const before = structuredClone({ stock, recipe });
    const result = run();
    if (!result.ok) throw Error(result.reason);
    expect(result).toEqual({
      ok: true,
      inventory: { owner: "a", capacity: 1, revision: 8, stock: [tool] },
      consumed: [ore],
      produced: [tool],
    });
    expect(Object.isFrozen(result.inventory.stock[0])).toBe(true);
    expect(Object.isFrozen(result.consumed)).toBe(true);
    expect(run(JSON.parse(JSON.stringify(result.inventory)))).toEqual({
      ok: false,
      reason: "stale",
    });
    expect(run({ ...stock, owner: "b" })).toMatchObject({
      ok: true,
      inventory: { owner: "b", revision: 8 },
    });
    expect({ stock, recipe }).toEqual(before);
    expect(Object.isFrozen(ore)).toBe(false);
  });
  it("never funds an input from an output and rejects overflow or exhausted revisions", () => {
    expect(
      run({ ...stock, stock: [] }, [{ ...recipe, outputs: [ore] }]),
    ).toEqual({ ok: false, reason: "ingredients" });
    expect(
      run(stock, [{ ...recipe, outputs: [{ ...tool, quantity: 3 }] }]),
    ).toEqual({ ok: false, reason: "capacity" });
    expect(
      run({
        ...stock,
        capacity: 1000001,
        stock: [ore, { ...tool, quantity: 1000000 }],
      }),
    ).toEqual({ ok: false, reason: "overflow" });
    const max = Number.MAX_SAFE_INTEGER;
    expect(
      resolveItemRecipe(
        items,
        [recipe],
        access,
        { ...stock, revision: max },
        { ...request, expectedRevision: max },
      ),
    ).toEqual({ ok: false, reason: "exhausted" });
  });
  it("enforces training, tier, discipline and known recipes", () => {
    for (const delta of [
      { apprenticeshipReady: false },
      { workshopTier: "local" as const },
      { discipline: "alchemy" as const },
    ])
      expect(
        resolveItemRecipe(
          items,
          [recipe],
          { ...access, ...delta },
          stock,
          request,
        ),
      ).toEqual({ ok: false, reason: "access" });
    expect(run(stock, [])).toEqual({ ok: false, reason: "unknown" });
  });
  it("settles multiple item types and leaves unrelated stock alone", () => {
    const wood = { kind: "wood", quantity: 1 };
    expect(
      run({ ...stock, stock: [{ ...ore, quantity: 3 }, wood], capacity: 3 }, [
        { ...recipe, ingredients: [ore, wood], outputs: [tool, wood] },
      ]),
    ).toMatchObject({
      ok: true,
      inventory: { stock: [{ ...ore, quantity: 1 }, tool, wood] },
    });
  });
  it("rejects malformed and ambiguous inputs before any credit", () => {
    for (const row of [
      { ...ore, quantity: 0 },
      { ...ore, quantity: 1.5 },
      { kind: "unknown", quantity: 1 },
      { ...ore, quantity: 1000001 },
    ])
      expect(() => run(stock, [{ ...recipe, ingredients: [row] }])).toThrow();
    for (const bad of [
      { ingredients: [] },
      { outputs: [] },
      { id: " " },
      { minimumTier: "invented" },
      { discipline: "other" },
      { outputs: [tool, tool] },
    ])
      expect(() => run(stock, [{ ...recipe, ...bad } as ItemRecipe])).toThrow();
    expect(() => run(stock, [recipe, recipe])).toThrow();
    expect(() => run(stock, new Array(257).fill(recipe))).toThrow();
    expect(() => run({ ...stock, stock: [ore, ore] })).toThrow();
    for (const bad of [
      null,
      {},
      { ...request, outputs: [tool] },
      { ...request, expectedRevision: -1 },
      Object.create(request),
      {
        get recipeId() {
          throw Error("getter");
        },
        expectedRevision: 7,
      },
    ]) {
      expect(() =>
        resolveItemRecipe(
          items,
          [recipe],
          access,
          stock,
          bad as typeof request,
        ),
      ).toThrow(/Invalid recipe/);
    }
  });
});
