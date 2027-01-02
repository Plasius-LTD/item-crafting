// Run from an isolated consumer after installing this branch's packed artifact
// and @plasius/gpu-model-renderer@0.9.0, as described in README.md.
import assert from "node:assert/strict";
import { editBlueprint, projectBlueprintGeometry, proposeBlueprint } from "@plasius/item-crafting";
import { batchNativeSurfaces, createNativeQueryScene, prepareNativeGeometry } from "@plasius/gpu-model-renderer";

const pattern = {
  id: "hearth-stool-v1",
  descriptions: ["wooden stool"],
  output: "craft:stool",
  discipline: "carpentry",
  minimumTier: "local",
  materials: [{ kind: "oak", pitchMm: 20, voxelsPerUnit: 20 }, { kind: "leather", pitchMm: 10, voxelsPerUnit: 400 }],
  parts: [
    { id: "seat", kind: "oak", origin: [0,400,0], size: [400,40,400], required: true },
    ...[0,1,2,3].map(i => ({ id: "leg" + (i+1), kind: "oak", origin: [i % 2 ? 340 : 20, 0, i > 1 ? 340 : 20], size: [40,400,40], required: true })),
    { id: "pad", kind: "leather", origin: [0,440,0], size: [400,10,400], optional: true },
  ],
};
// Unit box; presentation and query use the same projection transforms.
const box = {
  positions: new Float32Array([0,0,0,1,0,0,1,1,0,0,1,0,0,0,1,1,0,1,1,1,1,0,1,1]),
  indices: new Uint16Array([0,2,1,0,3,2,4,5,6,4,6,7,0,4,7,0,7,3,1,2,6,1,6,5,0,1,5,0,5,4,3,7,6,3,6,2]),
};
const placement = { anchorM: [1.88,.6138482016364772,.05], pivotMm: [200,0,200], firstInstanceId: 10000 };
const base = proposeBlueprint([pattern], "make me a wooden stool");
assert(base);
const padded = editBlueprint(pattern, base, { type: "add", id: "pad" });
const withoutSeat = editBlueprint(pattern, base, { type: "remove", id: "seat" });
const solid = prepareNativeGeometry(box);
const cast = (projection, x, z) => {
  const query = createNativeQueryScene(projection.solids.map(({ instanceId, world }) => ({
    geometry: solid, instanceId, world, side: "both",
  })), 96);
  return query.firstHit({ origin: [x, 2, z], direction: [0,-1,0], near: 0, far: 3 });
};
const before = projectBlueprintGeometry(pattern, base, placement);
assert.equal(cast(before, 1.88, .05)?.instanceId, 10000);
const after = projectBlueprintGeometry(pattern, padded, { ...placement, yawQuarterTurns: 1 });
assert.equal(cast(after, 1.88, .05)?.instanceId, 10005);
const actual = batchNativeSurfaces(after.cells.map(cell => ({
  ...box, world: cell.world, tint: cell.kind === "oak" ? [.57,.27,.095] : [.42,.09,.037],
})), 110000);
assert(actual.length > 0);
const missing = projectBlueprintGeometry(pattern, withoutSeat, { ...placement, yawQuarterTurns: 1 });
assert.equal(cast(missing, 1.88, .05), null);
const leg = missing.solids.find(part => part.partId === "leg1");
assert(leg);
const m = leg.world;
assert.equal(cast(missing, m[12] + (m[0] + m[8]) / 2, m[14] + (m[2] + m[10]) / 2)?.instanceId, 10001);
assert.deepEqual(before.plan.ingredients, [{ kind: "oak", quantity: 56 }]);
assert.deepEqual(after.plan.ingredients, [{ kind: "oak", quantity: 56 }, { kind: "leather", quantity: 4 }]);
console.log(JSON.stringify({
  baseCells: before.cells.length, paddedCells: after.cells.length, vertexData: actual.length,
  nativePicks: ["seat", "rotated pad", "removed seat miss", "retained rotated leg1"],
  queryOwner: "@plasius/gpu-model-renderer@0.9.0"
}, null, 2));
