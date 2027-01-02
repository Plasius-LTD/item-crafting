import { inspectBlueprint, type BlueprintPart, type BlueprintPattern, type BlueprintQuarterTurn, type BlueprintVoxelQueryOccupancy } from "./blueprint.js";

type XYZ = readonly [number, number, number];
/** Column-major affine unit-box transform in metres. */
export type BlueprintWorldMatrix = readonly [
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
  number, number, number, number,
];

export interface BlueprintPlacement {
  /** World point at which the supplied authored pivot is placed (metres). */
  readonly anchorM: XYZ;
  /** Local millimetre point around which presentation rotates. */
  readonly pivotMm: XYZ;
  /** Positive right-handed turns around world Y. Defaults to no rotation. */
  readonly yawQuarterTurns?: 0 | 1 | 2 | 3;
  /** First reserved nonzero uint32 instance ID, one per authored part. */
  readonly firstInstanceId: number;
  /** Required for shaped drafts: consumer will use exact voxel query occupancy. */
  readonly cutoutQueries?: true;
}

export interface BlueprintProjectedSolid {
  readonly partId: string;
  readonly kind: string;
  readonly instanceId: number;
  /** When present, this maps the occupancy grid's normalized local envelope,
   * not a filled collision box. Use the actual occupied cells for query geometry. */
  readonly world: BlueprintWorldMatrix;
  readonly queryOccupancy?: BlueprintVoxelQueryOccupancy;
}

export interface BlueprintProjectedCell {
  readonly partId: string;
  readonly kind: string;
  /** Stable ID of the exact component query geometry containing this cell. */
  readonly partInstanceId: number;
  readonly sizeMm: number;
  readonly world: BlueprintWorldMatrix;
}

export interface BlueprintGeometryProjection {
  readonly plan: ReturnType<typeof inspectBlueprint>;
  readonly solids: readonly BlueprintProjectedSolid[];
  readonly cells: readonly BlueprintProjectedCell[];
  /** Exact axis-aligned world bounds, null for a deliberately empty draft. */
  readonly boundsM: { readonly min: XYZ; readonly max: XYZ } | null;
}

const rotations = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const validVector = (value: XYZ, limit: number): boolean =>
  Array.isArray(value) && value.length === 3 &&
  [0, 1, 2].every((axis) =>
    Number.isFinite(value[axis]) && Math.abs(value[axis]!) <= limit,
  );

function validPlacement(placement: BlueprintPlacement, partCount: number): boolean {
  return !!placement && typeof placement === "object" &&
    Object.keys(placement).every(key =>
      ["anchorM", "pivotMm", "yawQuarterTurns", "firstInstanceId", "cutoutQueries"].includes(key),
    ) &&
    validVector(placement.anchorM, 1_000_000) &&
    validVector(placement.pivotMm, 4096) &&
    (placement.yawQuarterTurns === undefined ||
      [0, 1, 2, 3].includes(placement.yawQuarterTurns)) &&
    (placement.cutoutQueries===undefined||placement.cutoutQueries===true) &&
    Number.isSafeInteger(placement.firstInstanceId) &&
    placement.firstInstanceId >= 1 &&
    placement.firstInstanceId + partCount - 1 <= 0xffffffff;
}

const vector = (x: number, y: number, z: number): XYZ => Object.freeze([x, y, z]);
const zero = (n: number): number => n === 0 ? 0 : n;

/**
 * Pure geometry projection for a native unit-box renderer or query scene.
 * Both views are rebuilt from canonical occupied millimetre cells. There is
 * no render LOD, view scale, world admission, placement authorization or stock
 * mutation. The host must allocate non-overlapping instance ranges and submit
 * the same reviewed draft to its authoritative crafting/placement boundary.
 */
export function projectBlueprintGeometry(
  pattern: BlueprintPattern,
  draft: readonly BlueprintPart[],
  placement: BlueprintPlacement,
): BlueprintGeometryProjection {
  const plan = inspectBlueprint(pattern, draft);
  if (!validPlacement(placement, pattern.parts.length)) {
    throw new TypeError("Invalid blueprint placement");
  }
  if(plan.cutoutOccupancies && placement.cutoutQueries!==true) {
    throw new TypeError("Cutout projection requires exact voxel query occupancy");
  }
  const placementTurn = placement.yawQuarterTurns ?? 0;
  const [cos, sin] = rotations[placementTurn];
  const [ax, ay, az] = placement.anchorM;
  const [px, py, pz] = placement.pivotMm;

  function world([x, y, z]: XYZ, [w, h, d]: XYZ, turn: BlueprintQuarterTurn = 0): BlueprintWorldMatrix {
    // Rotate each unit-box basis from its authored local dimensions. Offset its
    // corner so the signed axes exactly fill the occupied assembly bounds.
    const localW = turn % 2 === 0 ? w : d;
    const localD = turn % 2 === 0 ? d : w;
    const ox = turn === 2 ? localW : turn === 3 ? localD : 0;
    const oz = turn === 1 ? localW : turn === 2 ? localD : 0;
    const [partCos, partSin] = rotations[(placementTurn + turn) % 4]!;
    const dx = (x + ox - px) / 1000;
    const dz = (z + oz - pz) / 1000;
    return Object.freeze([
      zero(partCos * localW / 1000), 0, zero(-partSin * localW / 1000), 0,
      0, h / 1000, 0, 0,
      zero(partSin * localD / 1000), 0, zero(partCos * localD / 1000), 0,
      ax + cos * dx + sin * dz, ay + (y - py) / 1000, az - sin * dx + cos * dz, 1,
    ]);
  }

  const authored = new Map(pattern.parts.map((part, index) => [
    part.id, { kind: part.kind, instanceId: placement.firstInstanceId + index },
  ] as const));
  const occupancyByPart=new Map(plan.cutoutOccupancies?.map(o=>[o.partId,o] as const)??[]);
  const solids: BlueprintProjectedSolid[] = plan.parts.map(part => {
    const source = authored.get(part.id)!; // Proven by inspectBlueprint.
    const queryOccupancy=occupancyByPart.get(part.id);
    return Object.freeze({
      partId: part.id,
      kind: source.kind,
      instanceId: source.instanceId,
      world: world(part.origin, part.size, part.yawQuarterTurns),
      ...(queryOccupancy?{queryOccupancy}:{}),
    });
  });
  const orientations = new Map(plan.parts.map(part => [part.id, part.yawQuarterTurns] as const));
  const cells: BlueprintProjectedCell[] = plan.voxels.map(cell => Object.freeze({
    partId: cell.part,
    kind: cell.kind,
    partInstanceId: authored.get(cell.part)!.instanceId,
    sizeMm: cell.sizeMm,
    world: world(cell.origin, [cell.sizeMm, cell.sizeMm, cell.sizeMm], orientations.get(cell.part)),
  }));

  let boundsM: BlueprintGeometryProjection["boundsM"] = null;
  if (solids.length !== 0) {
    let lowX = Infinity, lowY = Infinity, lowZ = Infinity;
    let highX = -Infinity, highY = -Infinity, highZ = -Infinity;
    const boundsGeometry=plan.cutoutOccupancies?
      [...solids.filter(s=>!s.queryOccupancy),...cells.filter(c=>occupancyByPart.has(c.partId))]:solids;
    for (const { world: m } of boundsGeometry) {
      // An affine unit-box AABB is translation plus signed axis extrema.
      lowX = Math.min(lowX, m[12] + Math.min(0, m[0]) + Math.min(0, m[8]));
      highX = Math.max(highX, m[12] + Math.max(0, m[0]) + Math.max(0, m[8]));
      lowY = Math.min(lowY, m[13]);
      highY = Math.max(highY, m[13] + m[5]);
      lowZ = Math.min(lowZ, m[14] + Math.min(0, m[2]) + Math.min(0, m[10]));
      highZ = Math.max(highZ, m[14] + Math.max(0, m[2]) + Math.max(0, m[10]));
    }
    boundsM = Object.freeze({
      min: vector(lowX, lowY, lowZ),
      max: vector(highX, highY, highZ),
    });
  }
  return Object.freeze({
    plan,
    solids: Object.freeze(solids),
    cells: Object.freeze(cells),
    boundsM,
  });
}
