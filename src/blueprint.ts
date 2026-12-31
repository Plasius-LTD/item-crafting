import { resolveItemRecipe, type ItemRecipe } from "./recipes.js";
import type { ItemCraftingAccessState } from "./index.js";
import type { ItemDefinition, StockSnapshot } from "@plasius/game-inventory";

type XYZ = readonly [number, number, number];
export interface BlueprintPart {
  readonly id: string;
  readonly origin: XYZ;
  readonly size: XYZ;
}
export interface BlueprintPattern extends Pick<
  ItemRecipe,
  "id" | "discipline" | "minimumTier"
> {
  readonly descriptions: readonly string[];
  readonly output: string;
  readonly materials: readonly {
    kind: string;
    pitchMm: number;
    voxelsPerUnit: number;
  }[];
  readonly parts: readonly (BlueprintPart & {
    kind: string;
    required?: boolean;
    optional?: boolean;
    travel?: XYZ;
    growth?: XYZ;
  })[];
}
export type BlueprintEdit =
  | { type: "add" | "remove"; id: string }
  | { type: "move"; id: string; origin: XYZ }
  | { type: "resize"; id: string; size: XYZ };
function check(ok: boolean): asserts ok {
  if (!ok) throw new TypeError("Invalid voxel blueprint");
}
const id = (s: string) =>
  typeof s === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,63}$/.test(s);
const bounded = (n: number, min = 0) =>
  Number.isSafeInteger(n) && n >= min && n <= 4096;
function vector(x: XYZ, min = 0): XYZ {
  check(
    Array.isArray(x) &&
      x.length === 3 &&
      [0, 1, 2].every((i) => bounded(x[i]!, min)),
  );
  return Object.freeze([x[0], x[1], x[2]]);
}
const zero: XYZ = [0, 0, 0];
const axes = [0, 1, 2] as const;
function definition(p: BlueprintPattern) {
  check(
    id(p.id) &&
      id(p.output) &&
      Array.isArray(p.parts) &&
      p.parts.length > 0 &&
      p.parts.length <= 32 &&
      Array.isArray(p.materials) &&
      p.materials.length > 0 &&
      p.materials.length <= 16,
  );
  const materials = new Map(
    p.materials.map((m) => {
      check(
        id(m.kind) &&
          m.kind !== p.output &&
          bounded(m.pitchMm, 1) &&
          bounded(m.voxelsPerUnit, 1),
      );
      return [m.kind, m] as const;
    }),
  );
  check(materials.size === p.materials.length);
  const ids = new Set<string>();
  for (const part of p.parts) {
    check(
      id(part.id) &&
        !ids.has(part.id) &&
        materials.has(part.kind) &&
        !(part.required && part.optional),
    );
    ids.add(part.id);
    vector(part.origin);
    vector(part.size, 1);
    vector(part.travel ?? zero);
    vector(part.growth ?? zero);
  }
  return materials;
}

/** Match an authored noun phrase or affirmative request. No execution or external model. */
export function proposeBlueprint(
  patterns: readonly BlueprintPattern[],
  description: string,
) {
  if (
    !Array.isArray(patterns) ||
    patterns.length > 128 ||
    typeof description !== "string" ||
    description.length > 160
  )
    return null;
  const noun = description
    .toLowerCase()
    .trim()
    .replace(/[.!]$/, "")
    .replace(
      /^(?:please )?(?:(?:build|make|craft)(?: me)? |i want (?:to (?:build|make|craft) )?)?(?:an? |the )?/,
      "",
    );
  if (!noun) return null;
  const selected = patterns.filter(
    (p) =>
      p.descriptions.length <= 32 &&
      p.descriptions.some((text: string) => text.toLowerCase() === noun),
  );
  if (selected.length !== 1) return null;
  const p: BlueprintPattern = selected[0]!;
  definition(p);
  return inspectBlueprint(
    p,
    p.parts
      .filter((x) => !x.optional)
      .map(({ id, size, origin }) => ({ id, size, origin })),
  ).parts;
}

function touches(a: BlueprintPart, b: BlueprintPart) {
  let faces = 0;
  for (const i of axes) {
    const overlap =
      Math.min(a.origin[i] + a.size[i], b.origin[i] + b.size[i]) -
      Math.max(a.origin[i], b.origin[i]);
    if (overlap < 0) return false;
    if (overlap === 0) faces++;
  }
  check(faces > 0);
  return faces === 1;
}

/** Millimetre boxes snap to their own material lattice. No camera or render LOD input. */
export function inspectBlueprint(
  pattern: BlueprintPattern,
  draft: readonly BlueprintPart[],
) {
  const materials = definition(pattern);
  check(Array.isArray(draft) && draft.length <= pattern.parts.length);
  const parts: BlueprintPart[] = [];
  const counts = new Map<string, number>();
  const voxels: { part: string; kind: string; origin: XYZ; sizeMm: number }[] =
    [];
  for (const spec of pattern.parts) {
    const part: BlueprintPart | undefined = draft.find((d) => d.id === spec.id);
    if (!part) continue;
    check(Object.keys(part).length === 3);
    const origin = vector(part.origin),
      size = vector(part.size, 1),
      unit = materials.get(spec.kind)!.pitchMm;
    for (const i of axes)
      check(
        origin[i] % unit === 0 &&
          size[i] % unit === 0 &&
          origin[i] + size[i] <= 4096 &&
          Math.abs(origin[i] - spec.origin[i]) <= (spec.travel ?? zero)[i] &&
          size[i] >= spec.size[i] &&
          size[i] - spec.size[i] <= (spec.growth ?? zero)[i],
      );
    const count = (size[0] * size[1] * size[2]) / unit ** 3;
    check(voxels.length + count <= 32768);
    counts.set(spec.kind, (counts.get(spec.kind) ?? 0) + count);
    parts.push(Object.freeze({ id: spec.id, origin, size }));
    for (let x = 0; x < size[0]; x += unit)
      for (let y = 0; y < size[1]; y += unit)
        for (let z = 0; z < size[2]; z += unit) {
          const at: XYZ = [x + origin[0], y + origin[1], z + origin[2]];
          voxels.push(
            Object.freeze({
              part: spec.id,
              kind: spec.kind,
              origin: Object.freeze(at),
              sizeMm: unit,
            }),
          );
        }
  }
  check(draft.length === parts.length);
  const edges = parts.map((a) => parts.filter((b) => a !== b && touches(a, b)));
  const seen = new Set<BlueprintPart>(parts.slice(0, 1));
  for (const a of seen) for (const b of edges[parts.indexOf(a)]!) seen.add(b);
  const complete =
    parts.length > 0 &&
    seen.size === parts.length &&
    pattern.parts.every((p) => !p.required || parts.some((b) => b.id === p.id));
  const ingredients = Array.from(counts, ([kind, n]) =>
    Object.freeze({
      kind,
      quantity: Math.ceil(n / materials.get(kind)!.voxelsPerUnit),
    }),
  );
  const review = JSON.stringify([
    pattern.id,
    pattern.output,
    pattern.materials.map((m) => [m.kind, m.pitchMm, m.voxelsPerUnit]),
    parts.map((p) => [
      p.id,
      pattern.parts.find((s) => s.id === p.id)!.kind,
      p.origin,
      p.size,
    ]),
    ingredients,
  ]);
  return Object.freeze({
    parts: Object.freeze(parts),
    voxels: Object.freeze(voxels),
    ingredients: Object.freeze(ingredients),
    complete,
    review,
  });
}

export function editBlueprint(
  pattern: BlueprintPattern,
  draft: readonly BlueprintPart[],
  edit: BlueprintEdit,
) {
  const parts = [...inspectBlueprint(pattern, draft).parts];
  const index = parts.findIndex((p) => p.id === edit.id);
  if (edit.type === "add") {
    const spec = pattern.parts.find((p) => p.id === edit.id);
    check(!!spec && index < 0);
    parts.push({ id: spec.id, origin: spec.origin, size: spec.size });
  } else {
    check(index >= 0);
    if (edit.type === "remove") parts.splice(index, 1);
    else if (edit.type === "move")
      parts[index] = { ...parts[index]!, origin: edit.origin };
    else if (edit.type === "resize")
      parts[index] = { ...parts[index]!, size: edit.size };
    else throw new TypeError("Unknown edit");
  }
  return inspectBlueprint(pattern, parts).parts;
}

/** The host owns pattern, access, stock and CAS. Persist object and next stock together. */
export function commitBlueprint(
  pattern: BlueprintPattern,
  draft: readonly BlueprintPart[],
  items: readonly ItemDefinition[],
  access: ItemCraftingAccessState,
  current: StockSnapshot,
  request: { expectedRevision: number; review: string },
) {
  const plan = inspectBlueprint(pattern, draft);
  if (!plan.complete) return { ok: false, reason: "incomplete" } as const;
  if (plan.review !== request.review)
    return { ok: false, reason: "changed" } as const;
  const recipe: ItemRecipe = {
    id: pattern.id,
    discipline: pattern.discipline,
    minimumTier: pattern.minimumTier,
    ingredients: plan.ingredients,
    outputs: [{ kind: pattern.output, quantity: 1 }],
  };
  const result = resolveItemRecipe(items, [recipe], access, current, {
    expectedRevision: request.expectedRevision,
    recipeId: pattern.id,
  });
  if (!result.ok) return result;
  return Object.freeze({
    ...result,
    object: Object.freeze({
      pattern: pattern.id,
      revision: result.inventory.revision,
      parts: plan.parts,
    }),
  });
}

/** Translate an exact authored edit phrase. Never accept a commit or copy cost from speech. */
export function describeBlueprintEdit(
  pattern: BlueprintPattern,
  draft: readonly BlueprintPart[],
  phrases: readonly { readonly words: string; readonly edit: BlueprintEdit }[],
  description: string,
) {
  check(Array.isArray(phrases) && phrases.length <= 128);
  if (typeof description !== "string" || description.length > 160) return null;
  const command = description
    .trim()
    .toLowerCase()
    .replace(/[.!]$/, "")
    .replace(/^please /, "");
  if (!command) return null;
  const matches = phrases.filter(
    (rule) => rule.words.toLowerCase() === command,
  );
  if (matches.length !== 1) return null;
  return editBlueprint(pattern, draft, matches[0]!.edit);
}
