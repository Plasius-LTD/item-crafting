import { describe, expect, it } from "vitest";
import {
  commitBlueprint,
  createCrafterSession,
  editBlueprint,
  inspectBlueprint,
  projectBlueprintGeometry,
  proposeBlueprint,
  type BlueprintPattern,
  type BlueprintPlacement,
  type BlueprintWorldMatrix,
} from "../src/index.js";

// Same authored dimensions, pitches and yields as the Hearthward v1 stool.
const pattern: BlueprintPattern = {
  id: "hearth-stool-v1",
  descriptions: ["wooden stool"],
  output: "craft:stool",
  discipline: "carpentry",
  minimumTier: "local",
  materials: [
    { kind: "oak", pitchMm: 20, voxelsPerUnit: 20 },
    { kind: "leather", pitchMm: 10, voxelsPerUnit: 400 },
  ],
  parts: [
    { id: "seat", kind: "oak", origin: [0, 400, 0], size: [400, 40, 400], required: true },
    ...[0, 1, 2, 3].map((i) => ({
      id: "leg" + (i + 1),
      kind: "oak",
      origin: [i % 2 ? 340 : 20, 0, i > 1 ? 340 : 20] as const,
      size: [40, 400, 40] as const,
      required: true,
      travel: [20, 0, 20] as const,
    })),
    { id: "pad", kind: "leather", origin: [0, 440, 0], size: [400, 10, 400], optional: true },
  ],
};
const stock = {
  owner: "bench",
  revision: 7,
  capacity: 3,
  stock: [{ kind: "oak", quantity: 60 }, { kind: "leather", quantity: 4 }],
};
const access = {
  apprenticeshipReady: true,
  discipline: "carpentry",
  workshopTier: "local",
} as const;
const items = ["oak", "leather", "craft:stool"].map((kind) => ({
  kind, units: 1, stackLimit: 64,
}));
const draft = () => proposeBlueprint([pattern], "make me a wooden stool")!;
const placement: BlueprintPlacement = {
  anchorM: [1.88, 0.6138482016364772, 0.05],
  pivotMm: [200, 0, 200],
  firstInstanceId: 10000,
};
function near(actual: readonly number[], expected: readonly number[]) {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((n, i) => expect(n).toBeCloseTo(expected[i]!, 10));
}
function transform(matrix: BlueprintWorldMatrix, [x, y, z]: readonly [number, number, number]) {
  return [
    matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12],
    matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
    matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
  ];
}
const corners = [0, 1].flatMap(x => [0, 1].flatMap(y => [0, 1].map(z => [x, y, z] as const)));
function bounds(matrices: readonly BlueprintWorldMatrix[]) {
  const points = matrices.flatMap(matrix => corners.map(point => transform(matrix, point)));
  return {
    min: [0,1,2].map(axis => Math.min(...points.map(point => point[axis]!))),
    max: [0,1,2].map(axis => Math.max(...points.map(point => point[axis]!))),
  };
}

describe("native blueprint geometry projection", () => {
  it("builds exact shared cuboids and explicit metre-scale material cells from the same canonical stool", () => {
    const original = draft();
    const checked = inspectBlueprint(pattern, original);
    const view = projectBlueprintGeometry(pattern, original, placement);
    expect(view.plan.review).toBe(checked.review);
    expect(view.plan.ingredients).toEqual([{ kind: "oak", quantity: 56 }]);
    expect(view.solids).toHaveLength(5);
    expect(view.cells).toHaveLength(1120);
    expect(view.solids.map(part => part.instanceId)).toEqual([10000, 10001, 10002, 10003, 10004]);
    const seat = view.solids[0]!;
    expect(seat.partId).toBe("seat");
    expect(seat.kind).toBe("oak");
    near(transform(seat.world, [0,0,0]), [1.68, 1.0138482016364772, -0.15]);
    near(transform(seat.world, [1,1,1]), [2.08, 1.0538482016364772, 0.25]);
    const seatCells = view.cells.filter(cell => cell.partInstanceId === seat.instanceId);
    expect(seatCells).toHaveLength(800);
    near(bounds(seatCells.map(cell => cell.world)).min, bounds([seat.world]).min);
    near(bounds(seatCells.map(cell => cell.world)).max, bounds([seat.world]).max);
    near(view.boundsM!.min, [1.68, .6138482016364772, -.15]);
    near(view.boundsM!.max, [2.08, 1.0538482016364772, .25]);
    expect(Object.isFrozen(view)).toBe(true);
    expect(Object.isFrozen(view.solids)).toBe(true);
    expect(Object.isFrozen(seat.world)).toBe(true);
    expect(Object.isFrozen(view.cells[0]!.world)).toBe(true);
    expect(Object.isFrozen(view.boundsM!.min)).toBe(true);
  });
  it("uses the same pivot and quarter-turn basis for exact picking and occupied cells, without changing stock", () => {
    const base = draft();
    const padded = editBlueprint(pattern, base, { type: "add", id: "pad" });
    const plan = inspectBlueprint(pattern, padded);
    const anchor: BlueprintPlacement = {
      anchorM: [0,0,0], pivotMm: [0,0,0], firstInstanceId: 1,
    };
    const expectations = [
      [.02,0, .02], [.02,0,-.02], [-.02,0,-.02], [-.02,0,.02],
    ] as const;
    for (const yawQuarterTurns of [0, 1, 2, 3] as const) {
      const view = projectBlueprintGeometry(pattern, padded, { ...anchor, yawQuarterTurns });
      expect(view.plan.review).toBe(plan.review);
      expect(view.cells.filter(cell => cell.kind === "leather")).toHaveLength(1600);
      expect(view.plan.ingredients).toEqual([{ kind: "oak", quantity: 56 }, { kind: "leather", quantity: 4 }]);
      const leg = view.solids.find(solid => solid.partId === "leg1")!;
      near(transform(leg.world, [0,0,0]), expectations[yawQuarterTurns]);
      const solidBounds = bounds(view.solids.map(solid => solid.world));
      const cellBounds = bounds(view.cells.map(cell => cell.world));
      near(solidBounds.min, cellBounds.min);
      near(solidBounds.max, cellBounds.max);
      near(view.boundsM!.min, solidBounds.min);
      near(view.boundsM!.max, solidBounds.max);
    }
  });
  it("keeps authored picking IDs stable when selected components are removed, added or moved", () => {
    const base = draft();
    const withoutSeat = editBlueprint(pattern, base, { type: "remove", id: "seat" });
    const missing = projectBlueprintGeometry(pattern, withoutSeat, placement);
    expect(missing.plan.complete).toBe(false);
    expect(missing.solids.map(solid => solid.instanceId)).toEqual([10001,10002,10003,10004]);
    const moved = editBlueprint(pattern, withoutSeat, { type: "move", id: "leg1", origin: [40,0,20] });
    const restored = editBlueprint(pattern, moved, { type: "add", id: "seat" });
    const view = projectBlueprintGeometry(pattern, restored, placement);
    expect(view.solids.map(solid => solid.instanceId)).toEqual([10000,10001,10002,10003,10004]);
    near(transform(view.solids[1]!.world, [0,0,0]), [1.72,.6138482016364772,-.13]);
    expect(view.plan.ingredients).toEqual([{ kind: "oak", quantity:56 }]);
    expect(view.plan.review).not.toBe(inspectBlueprint(pattern,base).review);
    const empty = projectBlueprintGeometry(pattern, [], placement);
    expect(empty.solids).toEqual([]);
    expect(empty.cells).toEqual([]);
    expect(empty.boundsM).toBeNull();
  });
  it("rejects invalid geometry, placement or instance ranges before exposing any model", () => {
    const base = draft();
    expect(() => projectBlueprintGeometry(pattern, [...base,base[0]!], placement)).toThrow();
    for (const bad of [
      { ...placement, anchorM: [NaN,0,0] },
      { ...placement, anchorM: [1e7,0,0] },
      { ...placement, anchorM: [1,2] },
      { ...placement, pivotMm: [4097,0,0] },
      { ...placement, yawQuarterTurns: 4 },
      { ...placement, yawQuarterTurns: 1.5 },
      { ...placement, firstInstanceId: 0 },
      { ...placement, firstInstanceId: 0xffffffff },
      { ...placement, firstInstanceId: 0.5 },
      { ...placement, scale: [0,0,0] },
    ] as unknown as BlueprintPlacement[]) {
      expect(() => projectBlueprintGeometry(pattern, base, bad)).toThrow();
    }
  });
  it("never authorizes inventory mutation: cancel, shortage, stale and duplicate settlement remain host-fenced", () => {
    const before = structuredClone(stock);
    const s = createCrafterSession(pattern, items);
    const ctx = { stock, access, focus: 1 };
    for (const command of ["enter crafter", "load oak", "combination mode", "review"]) {
      const result = s.command(ctx, s.epoch(), command);
      if (result.plan) projectBlueprintGeometry(pattern, result.plan.parts, placement);
    }
    const oldEpoch = s.epoch();
    expect(s.command(ctx, oldEpoch, "cancel").status).toBe("cancelled");
    expect(s.command(ctx, oldEpoch, "confirm").status).toBe("stale");
    expect(stock).toEqual(before);

    const base = draft();
    const view = projectBlueprintGeometry(pattern, base, placement);
    const req = {expectedRevision:7, review:view.plan.review};
    const shortage = commitBlueprint(pattern,base,items,access,{...stock,stock:[]},req);
    expect(shortage).toEqual({ok:false,reason:"ingredients"});
    const created = commitBlueprint(pattern,base,items,access,stock,req);
    if (!created.ok) throw Error(created.reason);
    expect(created.inventory.stock).toContainEqual({kind:"craft:stool", quantity:1});
    const restored = projectBlueprintGeometry(pattern, created.object.parts, {...placement, yawQuarterTurns: 1});
    expect(restored.plan.review).toBe(view.plan.review);
    expect(commitBlueprint(pattern,base,items,access,created.inventory,req)).toEqual({ok:false,reason:"stale"});
    expect(stock).toEqual(before);
  });
});
