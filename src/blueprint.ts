import { resolveItemRecipe, type ItemRecipe } from "./recipes.js";
import { cutoutOccupancy, cutoutRemainder, orientBox, type BlueprintBoxMm, type BlueprintVoxelQueryOccupancy } from "./blueprint-occupancy.js";
export type { BlueprintBoxMm, BlueprintVoxelQueryOccupancy } from "./blueprint-occupancy.js";
import type { ItemCraftingAccessState } from "./index.js";
import type { ItemDefinition, StockSnapshot } from "@plasius/game-inventory";

type XYZ = readonly [number, number, number];
export type BlueprintQuarterTurn = 0 | 1 | 2 | 3;
export interface BlueprintPart {
  readonly id: string;
  readonly origin: XYZ;
  /** Assembly-axis envelope dimensions in millimetres; a cutout removes cells, not the envelope. */
  readonly size: XYZ;
  /** Absolute right-handed Y turn from the authored local material axes. */
  readonly yawQuarterTurns?: BlueprintQuarterTurn;
  /** Active author-approved local rectangular cutout; omitted for an uncut part. */
  readonly cutout?: true;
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
  readonly parts: readonly (Omit<BlueprintPart, "yawQuarterTurns" | "cutout"> & {
    kind: string;
    required?: boolean;
    optional?: boolean;
    travel?: XYZ;
    growth?: XYZ;
    /** Authored opt-in, strictly ascending and starts at zero. */
    allowedYawQuarterTurns?: readonly BlueprintQuarterTurn[];
    /** One optional rectangular void, local millimetres, on this material lattice. */
    allowedCutout?: BlueprintBoxMm;
  })[];
}
export type BlueprintEdit =
  | { type: "add" | "remove"; id: string }
  | { type: "move"; id: string; origin: XYZ }
  | { type: "resize"; id: string; size: XYZ }
  | { type: "rotate"; id: string; yawQuarterTurns: BlueprintQuarterTurn }
  | { type: "cutout"; id: string; enabled: boolean };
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
const quarterTurn = (value: unknown): value is BlueprintQuarterTurn =>
  value === 0 || value === 1 || value === 2 || value === 3;
/** Odd horizontal quarter turns exchange the occupied x/z extents. */
function localAxes(size: XYZ, turn: BlueprintQuarterTurn): XYZ {
  return turn % 2 === 0 ? size : [size[2], size[1], size[0]];
}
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
        !(part.required && part.optional) &&
        !Object.hasOwn(part, "yawQuarterTurns") && !Object.hasOwn(part, "cutout"),
    );
    ids.add(part.id);
    vector(part.origin);
    vector(part.size, 1);
    vector(part.travel ?? zero);
    vector(part.growth ?? zero);
    const allowed = part.allowedYawQuarterTurns;
    if (allowed !== undefined) {
      check(Array.isArray(allowed) && allowed.length >= 1 && allowed.length <= 4 &&
        allowed[0] === 0 && [...allowed].every((turn, index) =>
          quarterTurn(turn) && (index === 0 || turn > allowed[index - 1]!),
        ));
    }
    if (part.allowedCutout !== undefined) {
      const cut = part.allowedCutout;
      check(!!cut && typeof cut === "object" && Object.keys(cut).length === 2 &&
        Object.hasOwn(cut, "origin") && Object.hasOwn(cut, "size"));
      const origin=vector(cut.origin),size=vector(cut.size,1);
      const pitch=materials.get(part.kind)!.pitchMm;
      check(axes.every(i=>origin[i]%pitch===0&&size[i]%pitch===0&&origin[i]+size[i]<=part.size[i]) &&
        (size.some((axis,i)=>axis<part.size[i]!) || (part.growth??zero).some((n:number)=>n>=pitch)));
    }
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

function touches(a: BlueprintBoxMm, b: BlueprintBoxMm) {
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

function connectedRemainder(pieces:readonly BlueprintBoxMm[]):boolean {
  if (pieces.length === 0) return false;
  const seen=new Set([pieces[0]!]);
  for(const a of seen)for(const b of pieces)if(a!==b&&touches(a,b))seen.add(b);
  return seen.size===pieces.length;
}
function pieceContact(a:readonly BlueprintBoxMm[],b:readonly BlueprintBoxMm[]):boolean {
  // Do not short-circuit on contact: a later overlap must still reject.
  let contact=false;
  for(const left of a)for(const right of b)if(touches(left,right))contact=true;
  return contact;
}

/** Material solids snap to their own lattice. No camera or render LOD input. */
export function inspectBlueprint(
  pattern: BlueprintPattern,
  draft: readonly BlueprintPart[],
) {
  const materials = definition(pattern);
  check(Array.isArray(draft) && draft.length <= pattern.parts.length);
  for (const part of draft) {
    check(!!part && typeof part === "object" && !Array.isArray(part) &&
      Object.hasOwn(Object.getOwnPropertyDescriptor(part, "id") ?? {}, "value"));
  }
  const parts: BlueprintPart[] = [];
  const counts = new Map<string, number>();
  const piecesByPart=new Map<string,readonly BlueprintBoxMm[]>();
  const cutoutOccupancies:BlueprintVoxelQueryOccupancy[]=[];
  let envelopeCells=0;
  const voxels: { part: string; kind: string; origin: XYZ; sizeMm: number }[] =
    [];
  for (const spec of pattern.parts) {
    const part: BlueprintPart | undefined = draft.find((d) => d.id === spec.id);
    if (!part) continue;
    const keys = Reflect.ownKeys(part);
    const hasTurn = Object.hasOwn(part, "yawQuarterTurns");
    const hasCutout=Object.hasOwn(part,"cutout");
    check(keys.length === 3+Number(hasTurn)+Number(hasCutout) &&
      ["id", "origin", "size"].every(key => Object.hasOwn(part, key)) &&
      keys.every(key => typeof key === "string" &&
        ["id", "origin", "size", "yawQuarterTurns", "cutout"].includes(key) &&
        Object.hasOwn(Object.getOwnPropertyDescriptor(part, key) ?? {}, "value")));
    check((hasTurn || !("yawQuarterTurns" in part)) && (hasCutout || !("cutout" in part)));
    const cutout=hasCutout?part.cutout:undefined;
    check(cutout===undefined||(cutout===true&&!!spec.allowedCutout));
    const suppliedTurn = hasTurn ? part.yawQuarterTurns : undefined;
    const turn = suppliedTurn === undefined ? 0 : suppliedTurn;
    check(quarterTurn(turn) &&
      (spec.allowedYawQuarterTurns ? spec.allowedYawQuarterTurns.includes(turn) : turn === 0));
    const origin = vector(part.origin),
      size = vector(part.size, 1),
      authoredSize = localAxes(size, turn),
      unit = materials.get(spec.kind)!.pitchMm;
    for (const i of axes)
      check(
        origin[i] % unit === 0 &&
          size[i] % unit === 0 &&
          origin[i] + size[i] <= 4096 &&
          Math.abs(origin[i] - spec.origin[i]) <= (spec.travel ?? zero)[i] &&
          authoredSize[i] >= spec.size[i] &&
          authoredSize[i] - spec.size[i] <= (spec.growth ?? zero)[i],
      );
    const envelopeCount = (size[0] * size[1] * size[2]) / unit ** 3;
    envelopeCells+=envelopeCount;
    // Keep the existing full-envelope budget even when cells are removed.
    check(envelopeCells<=32768);
    const before=voxels.length;
    const emit=(at:XYZ)=>voxels.push(Object.freeze({part:spec.id,kind:spec.kind,origin:Object.freeze(at),sizeMm:unit}));
    // Canonical zero-turn/uncut part and review remain byte-for-byte compatible.
    parts.push(Object.freeze({id:spec.id,origin,size,
      ...(turn===0?{}:{yawQuarterTurns:turn}),...(cutout===true?{cutout:true as const}:{})}));
    if(cutout===true){
      const remainder=cutoutRemainder(authoredSize,spec.allowedCutout!);
      check(connectedRemainder(remainder));
      piecesByPart.set(spec.id,remainder.map(piece=>orientBox(piece,authoredSize,turn,origin)));
      const occupancy=cutoutOccupancy(spec.id,authoredSize,unit,remainder);
      cutoutOccupancies.push(occupancy);
      const [sx,sy,sz]=occupancy.dimensions;
      for(let y=0;y<sy;y++)for(let z=0;z<sz;z++)for(let x=0;x<sx;x++){
        if(occupancy.solid[x+sx*(z+sz*y)]===1)
          emit(orientBox({origin:[x*unit,y*unit,z*unit],size:[unit,unit,unit]},authoredSize,turn,origin).origin);
      }
    }else{
      piecesByPart.set(spec.id,[{origin,size}]);
      // Preserve the existing canonical voxel ordering for all legacy boxes.
      for(let x=0;x<size[0];x+=unit)for(let y=0;y<size[1];y+=unit)for(let z=0;z<size[2];z+=unit)
        emit([x+origin[0],y+origin[1],z+origin[2]]);
    }
    counts.set(spec.kind,(counts.get(spec.kind)??0)+voxels.length-before);
  }
  check(draft.length === parts.length);
  const edges = parts.map((a) => parts.filter((b) => a !== b &&
    pieceContact(piecesByPart.get(a.id)!,piecesByPart.get(b.id)!)));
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
      ...(p.yawQuarterTurns === undefined ? [] : [p.yawQuarterTurns]),
      ...(p.cutout === true ? [["cutout",pattern.parts.find(s=>s.id===p.id)!.allowedCutout!.origin,
        pattern.parts.find(s=>s.id===p.id)!.allowedCutout!.size]] : []),
    ]),
    ingredients,
  ]);
  return Object.freeze({
    parts: Object.freeze(parts),
    voxels: Object.freeze(voxels),
    ingredients: Object.freeze(ingredients),
    complete,
    review,
    ...(cutoutOccupancies.length===0?{}:{cutoutOccupancies:Object.freeze(cutoutOccupancies)}),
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
    else if (edit.type === "rotate") {
      check(quarterTurn(edit.yawQuarterTurns));
      const part = parts[index]!;
      const { yawQuarterTurns: previous = 0, id, origin, size, cutout } = part;
      const authoredSize = localAxes(size, previous);
      const occupiedSize = localAxes(authoredSize, edit.yawQuarterTurns);
      // Rotate at the same assembly lattice minimum, not a fractional centre.
      // Inspection checks the complete resulting occupancy and authored limits.
      parts[index] = {id,origin,size:occupiedSize,
        ...(edit.yawQuarterTurns===0?{}:{yawQuarterTurns:edit.yawQuarterTurns}),
        ...(cutout===true?{cutout:true as const}:{})};
    } else if(edit.type==="cutout"){
      check(typeof edit.enabled==="boolean"&&!!pattern.parts.find(p=>p.id===edit.id)?.allowedCutout);
      const {cutout:previous,...part}=parts[index]!;
      void previous;
      parts[index]=edit.enabled?{...part,cutout:true}:part;
    } else throw new TypeError("Unknown edit");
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
