# @plasius/item-crafting

[![npm version](https://img.shields.io/npm/v/@plasius/item-crafting.svg)](https://www.npmjs.com/package/@plasius/item-crafting)
[![Build Status](https://img.shields.io/github/actions/workflow/status/Plasius-LTD/item-crafting/ci.yml?branch=main&label=build&style=flat)](https://github.com/Plasius-LTD/item-crafting/actions/workflows/ci.yml)
[![coverage](https://img.shields.io/codecov/c/github/Plasius-LTD/item-crafting)](https://codecov.io/gh/Plasius-LTD/item-crafting)
[![License](https://img.shields.io/github/license/Plasius-LTD/item-crafting)](./LICENSE)
[![Code of Conduct](https://img.shields.io/badge/code%20of%20conduct-yes-blue.svg)](./CODE_OF_CONDUCT.md)
[![Security Policy](https://img.shields.io/badge/security%20policy-yes-orange.svg)](./SECURITY.md)
[![Changelog](https://img.shields.io/badge/changelog-md-blue.svg)](./CHANGELOG.md)

Apprenticeship-gated item-crafting access and authority boundary contracts for Plasius.

Factory helpers reject blank identifiers, unsupported enums, invalid timestamps, and malformed retry metadata at runtime before freezing public contract payloads.

The next pre-1.0 minor release tightens runtime validation for
`createItemCraftingAccessState` and `createItemCraftingHandoffContract`.
Pass `apprenticeshipReady` as a boolean. Both `true` and `false` are preserved
in the frozen result. Missing values, `null`, `undefined`, numbers and strings
such as `"false"` throw an error. Hosts retain authority over readiness and access.

Apache-2.0. ESM + CJS builds. TypeScript types included.

## Installation

```bash
npm install @plasius/item-crafting
```

## Scope

`@plasius/item-crafting` owns the authority-side boundary for:

- apprenticeship-gated access state
- crafting discipline readiness
- workshop boundary metadata
- privacy-safe crafting work-order payloads and workshop throughput assumptions
- portable host descriptors for training-to-crafting handoffs
- bounded retry and failure-policy metadata for handoff contracts

## Demo

```bash
npm run build
node demo/example.mjs
```

## Usage

```ts
import {
  createHandoffRetryPolicy,
  createItemCraftingAccessState,
  createItemCraftingHandoffContract,
  createItemCraftingWorkOrderRecord,
  defaultItemCraftingThroughputAssumptions,
  itemCraftingPrivacyScaleRollout,
} from "@plasius/item-crafting";

const state = createItemCraftingAccessState({
  apprenticeshipReady: true,
  discipline: "smithing",
  workshopTier: "local",
});

const workOrder = createItemCraftingWorkOrderRecord({
  crafterSubjectId: "crafter-sub-1",
  workshopId: "workshop-1",
  discipline: state.discipline,
  workshopTier: state.workshopTier,
  updatedAtIso: new Date().toISOString(),
});

console.log(itemCraftingPrivacyScaleRollout.featureFlagId);
console.log(defaultItemCraftingThroughputAssumptions.maxConcurrentWorkOrders);
console.log(workOrder.workshopId);

const retryPolicy = createHandoffRetryPolicy({
  timeoutMs: 1250,
  maxAttempts: 3,
  retryableFailureCodes: ["CRAFTING_TIMEOUT"],
  terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
});

const handoff = createItemCraftingHandoffContract({
  handoffId: "handoff-1",
  apprenticeshipReady: state.apprenticeshipReady,
  discipline: state.discipline,
  workshopTier: state.workshopTier,
  sourceHost: {
    hostId: "training-authority",
    runtime: "server",
    transport: "http",
    capabilityFlags: ["trace-linked"],
  },
  targetHost: {
    hostId: "crafting-authority",
    runtime: "worker",
    transport: "queue",
    capabilityFlags: ["replay-safe"],
  },
  retryPolicy,
});

console.log(handoff.targetHost.transport);
```

## Privacy And Scale Baseline

The package exports an inherited rollout descriptor for the cross-repo feature
flag `isekai.training-progression.privacy-scale.enabled`.

When that rollout is enabled, package consumers should prefer the minimal
`ItemCraftingWorkOrderRecord` contract:

- `crafterSubjectId` is the only player-linked identifier and is expected to be
  pseudonymous
- profile names, chat text, payment details, and free-form work notes are
  outside the package contract
- `itemCraftingFieldPolicies` documents the retention and sensitivity
  expectation for every exported work-order field
- `defaultItemCraftingThroughputAssumptions` publishes the validated workshop
  and crafting-event envelope used by the package docs and tests

## Governance

- ADRs: [docs/adrs](./docs/adrs)
- TDRs: [docs/tdrs](./docs/tdrs)
- Design notes: [docs/design](./docs/design)

<!-- BEGIN PLASIUS RELEASE INTEGRITY -->
## Release integrity

CI keeps the administrative contributor registry outside Git and npm package
artifacts using exact, case-normalised path checks. CI runs on approved
GitHub-hosted runners for same-repository pull requests and `main`, with
package-manager cache finalization disabled; fork PR code is denied.
Publication uses the GitHub-hosted `production` job with Node 24 and a pinned
npm 11.6.2 client. It is token-free and proceeds only while the prepared SHA
is the exact `main` head after successful push-triggered CI. Do not dispatch CD
until the npm trusted-publisher binding is verified.
<!-- END PLASIUS RELEASE INTEGRITY -->

### Resolve a workshop recipe

The server supplies the item catalogue, recipes, current inventory and verified access. The request contains only the recipe ID and expected inventory revision. For example, a full one-slot inventory can fit its new tool because the two ore units are spent first.

```ts
import { resolveItemRecipe } from "@plasius/item-crafting";

const result = resolveItemRecipe(
  [
    { kind: "ore", units: 1, stackLimit: 2 },
    { kind: "tool", units: 1, stackLimit: 1 },
  ],
  [{
    id: "forge", discipline: "smithing", minimumTier: "guild",
    ingredients: [{ kind: "ore", quantity: 2 }],
    outputs: [{ kind: "tool", quantity: 1 }],
  }],
  { apprenticeshipReady: true, discipline: "smithing", workshopTier: "guild" },
  { owner: "example", revision: 7, capacity: 1, stock: [{ kind: "ore", quantity: 2 }] },
  { recipeId: "forge", expectedRevision: 7 },
);
if (result.ok) {
  // Commit result.inventory only if this owner still has revision 7.
  // Publish result.consumed and result.produced only after that commit.
}
```

Use plain data with exact fields. Up to 256 recipes can be supplied. Each side needs one to 256 distinct known kinds with positive quantities up to one million per kind. The same uniqueness and quantity rules apply to stock, which may be empty. Owner and recipe IDs use the inventory token format. Invalid data throws before any change. The entire supplied catalogue is validated on each call. Keep it scoped to the workshop. Work scales with rows and catalogue size, never quantity.

Expected failures return only `ok: false` and a reason of `unknown`, `stale`, `exhausted`, `access`, `ingredients`, `overflow` or `capacity`. Tiers ascend from local to guild to academy. Outputs cannot fund inputs and the final inventory must fit. Successful snapshots and deltas are frozen. The caller owns authentication, eligibility, revision checks at durable commit and retry receipts. A repeated request against the old snapshot would compute the same result again. Never use the returned owner ID as proof of authority.

## Editable voxel blueprints

Use an immutable, versioned, host-authored `BlueprintPattern`. An affirmative
description such as “make me a wooden stool” selects an authored noun phrase
with `proposeBlueprint`. A mismatch or ambiguity returns null. The host may
supply checked transcript text. No model, recording or permission is needed.
Use `describeBlueprintEdit` for exact authored edit phrases or `editBlueprint`
for add, remove, move, resize, author-opted component rotation and cutout. Work only
on the returned draft.

`inspectBlueprint` returns explicit cubic material cells in millimetres,
component IDs, ingredient stack quantities, assembly completeness and the
review string. Removing required parts is allowed in a draft. An incomplete
assembly cannot settle. Only after explicit confirmation call
`commitBlueprint(pattern, parts, items, access, current, {expectedRevision, review})`
with freshly read host stock. Persist its object and inventory together with
an owner-scoped compare-and-set. On a lost response read that receipt before
retrying. The review string detects changed plans and is not authorization.
Keep the old pattern version available when restoring a manufactured item.
See [ADR 0004](docs/adrs/adr-0004-voxel-blueprints.md).

### Transient work area

Create one `createCrafterSession(pattern, items)` per trusted workshop focus.
Capture `session.epoch()` **before** each gesture or local command. Call
`session.command({ stock, access, focus }, capturedEpoch, input)` with fresh
host data. The bounded vocabulary includes “enter crafter”, “material mode”,
“load <kind>”, “load <part id>”, “combination mode”, “review”, “confirm” and
“cancel”. A gesture can supply a BlueprintEdit directly. Display the returned
plan using its millimetre cells. Discard the session on exit, blur or logout.

Only a reviewed connected assembly of at least two components can propose
an order. This never writes inventory. Reauthorize the subject and use
`commitBlueprint` with fresh stock and the returned parts and order before
the host atomically saves the receipt, object and replacement inventory.

### Native blueprint projection

For a visible 3D blueprint or assembled world object, call the pure
`projectBlueprintGeometry(pattern, draft, placement)` projection.
It calls the canonical inspection, keeps its review and ingredients intact,
and returns exact occupied part solids and material cells. Both sets use the
same column-major unit-box matrices in metres and the same authored part
identity. Use the exact solids for queries, the cells for voxel surface
presentation, and the returned world bounds for framing with your existing
camera controls. Camera orbit, pinch/zoom and highlighting are presentation
only: they must not alter costs or be inputs to settlement.

```ts
import { projectBlueprintGeometry } from "@plasius/item-crafting";

const geometry = projectBlueprintGeometry(pattern, draft, {
  anchorM: [1.88, 0.61, 0.05],
  pivotMm: [200, 0, 200],
  yawQuarterTurns: 1,
  firstInstanceId: 10000,
});
// Use solid.world and solid.instanceId with an exact unit-box query mesh.
// Use cell.world and cell.kind to submit material-tinted unit-box surfaces;
// cell.partInstanceId identifies the corresponding exact query solid.
```

The positive right-handed Y quarter-turn rotates presentation around
`pivotMm`, placed at `anchorM`. The host reserves a non-overlapping positive
uint32 instance-ID range of all authored parts, including absent parts, so
their IDs remain stable through draft edits. Empty drafts return no geometry
and null bounds. Projection validates its bounded inputs, never authorizes a
world location, edits stock or commits. Use the existing session, explicit
review and host CAS before manufacturing.

An isolated consumer example in
`demo/native-blueprint-projection.mjs` uses the published native query and
batching entry points (no Three.js, GPU device, hosted session or provider).
To reproduce its package boundary verification:

```bash
npm run build
root="$PWD"
scratch="$(mktemp -d)"
npm pack --ignore-scripts --pack-destination "$scratch"
cd "$scratch"
npm init -y
npm install --ignore-scripts "$scratch"/plasius-item-crafting-*.tgz @plasius/gpu-model-renderer@0.9.0
cp "$root/demo/native-blueprint-projection.mjs" proof.mjs
node proof.mjs
```


### Rotate a physical component, not the camera

A trusted pattern author may opt an individual component into horizontal
quarter turns using `allowedYawQuarterTurns: [0, 1, 2, 3]` (strictly ascending,
starting at zero). Without that declaration the component can only use
its original orientation. This enables a real part edit independent of orbit,
pinch or whole-object presentation yaw.

```ts
// After authoring a component which permits this turn:
const turned = editBlueprint(pattern, draft, {
  type: "rotate",
  id: "leg1",
  yawQuarterTurns: 1, // absolute positive right-handed Y quarter turn
});
const review = inspectBlueprint(pattern, turned);
```

The component's existing grid-minimum corner remains its anchor. Odd quarter
turns exchange occupied x/z dimensions; check authored growth in the component's
original local axes. `BlueprintPart.size` gives the assembly-axis envelope dimensions in
millimetres (including after rotation); any approved cutout removes actual
occupied cells inside that envelope. `move` and `resize`
continue to edit these occupied coordinates; rotation is not fractional
rotation around a centre which could leave the material lattice. The author
can allow bounded moves separately. Rotation still rejects overlap/off-grid
or unsupported extents, recalculates positive face connectivity and exact
material cells, and never creates/debits stock. A disconnected proposal is
incomplete and cannot settle. Component yaw is review-bound even if square
geometry has unchanged extents. Rotation to zero restores the original
three-field part representation; existing unrotated patterns and their
review strings are unchanged. The host must retain the orientation field
and pattern version when persisting newly rotated objects.

Native geometry projection composes the component's authored basis with the
existing placement yaw and keeps exact cuboid query solids and material cell
transforms within the same occupied bounds. Authored part IDs and instance
ranges remain unchanged through rotation. No edit adds a new material rate,
recipe, workshop tier or permission. The same session epoch, explicit review
and inventory CAS determine whether manufacturing can settle.

The optional installed proof `demo/component-rotation-pvox.mjs` exercises
the currently published GLB importer, PVOX static compiler and validator,
native surface renderer and native query scene:

```bash
npm run build
root="$PWD"
scratch="$(mktemp -d)"
npm pack --ignore-scripts --pack-destination "$scratch"
cd "$scratch"
npm init -y
npm install --ignore-scripts "$scratch"/plasius-item-crafting-*.tgz \
  item-crafting-baseline@npm:@plasius/item-crafting@0.6.0 \
  @plasius/gpu-model-gltf@0.6.2 @plasius/gpu-model-voxel@0.2.0 \
  @plasius/gpu-model-renderer@0.9.0
cp "$root/demo/component-rotation-pvox.mjs" proof.mjs
node proof.mjs
```

The proof generates an original procedural cube GLB locally, uses the
public static import and PVOX validator, and batches decoded PVOX shell
surfaces only as material-cell presentation. It keeps authoritative exact
solid picking based on the checked blueprint dimensions, not on an inferred
solid interior of the shell. Local fixture import flags are test values,
not live feature activation. No provider or hosted save is involved.


### Authored mortises and notches

An authored component may declare one optional rectangular void in its own
material-local millimetre coordinates. It must fit the base component and snap
to its material pitch. A cutout that would consume the whole base is only an
author option if growth can leave material; actual empty or internally
disconnected components are rejected. The draft only toggles the approved void,
never supplies freeform coordinates. Keep the peg or insert optional until
the mating void has been cut if their full envelopes would overlap.

```ts
// Author definition (dimensions and material rates come from the trusted pattern):
const frame = {
  id: "frame", kind: "oak", origin: [0, 0, 0], size: [100, 40, 100],
  required: true, allowedYawQuarterTurns: [0, 1, 2, 3],
  allowedCutout: { origin: [20, 0, 20], size: [60, 40, 60] },
} as const;
// Player's checked edit, without choosing new cutout coordinates or pricing:
const carved = editBlueprint(pattern, draft, {
  type: "cutout", id: "frame", enabled: true,
});
const geometry = projectBlueprintGeometry(pattern, carved, {
  anchorM: [0, 0, 0], pivotMm: [0, 0, 0], firstInstanceId: 101,
  cutoutQueries: true,
});
```

Only occupied cells count towards ingredients. The solid remainder must be one
face-connected component and assemblies must connect by positive face contact
of real material (including a tenon touching the inside of a mortise). Real
intersections still reject, even if another surface touches. A peg floating
in a void without face contact is incomplete. The existing full-envelope
32,768-cell budget still applies including removed cells, constraining empty
space and mask allocations. Cutouts rotate with their authored local axes and
remain fixed within the base dimensions when permitted growth adds material.

Uncut parts and review strings remain unchanged; the active cutout flag and
exact authored void are bound to review and the flag is retained in committed
parts. No stock is spent while editing, disabling or cancelling the draft.
Persist and restore with the exact pattern version, and use the existing
review/confirmation/revision CAS before manufacturing. The shape rule is
geometric connectivity, not a structural strength or load calculation.

**Exact shaped query contract.** The projection rejects active cutouts unless
the caller explicitly supports `cutoutQueries: true`. A shaped solid still
has its original single stable instance ID and transform, but that transform
maps its normalized **envelope**, not a filled box. Its immutable
`queryOccupancy` supplies local `dimensions` [x,y,z], material `pitchMm` and
binary `solid` in VoxelChunk's x-fast, z-next, y-slowest order:
`x + sizeX * (z + sizeZ * y)`. Use the actual mask to build exact collision
geometry, not the envelope. The installed proof passes that mask to
the existing published `buildVoxelCollisionMesh` from
`@plasius/gpu-world-generator`, normalizes the result to the local envelope
and uses `prepareNativeGeometry` / native picking from
`@plasius/gpu-model-renderer`. The same exact cells drive material
presentation and actual occupied world bounds. No duplicate meshing kernel,
terrain generation, inferred PVOX-shell solid, or new runtime dependency
is added to crafting. A host without shaped-query integration must not opt in.

Reproduce the isolated package proof after building and packing:

```bash
npm run build
root="$PWD"
scratch="$(mktemp -d)"
npm pack --ignore-scripts --pack-destination "$scratch"
cd "$scratch"
npm init -y
npm install --ignore-scripts "$scratch"/plasius-item-crafting-*.tgz \
  item-crafting-baseline@npm:@plasius/item-crafting@0.6.0 \
  @plasius/gpu-world-generator@0.2.0 @plasius/gpu-model-renderer@0.9.0
cp "$root/demo/component-cutout-voxel-chunk.mjs" proof.mjs
node proof.mjs
```

The proof constructs real VoxelChunk collision masks from checked occupancy,
verifies the original solid frame hit, cutout miss, surviving frame hit,
inserted tenon hit, rotated asymmetric void and exact material quantities.
It does not load or infer PVOX shell collision or mutate any hosted state.

### Bounded freeform workbench

Hosts can opt into a versioned `FreeformBlueprintPolicy` for a finite workbench, independent of existing authored recipes. The host owns the material catalogue, output type, lattice/rates and apprenticeship admission. The player edits up to 32 reserved stable slots: single material cells, rectangular components, exact local rectangular mortises, and quarter turns via `editFreeformDraft`. Components may temporarily be disconnected or floating in the preview; only a positive-face-connected assembly with at least one actual occupied cell at its ground plane can be reviewed. This is geometric support, not a load-bearing structural guarantee.

`projectFreeformBlueprint` uses the same original native projection and occupied cell/material accounting, so preview and saved model must share the actual occupancy, not a filled box over a cutout. Edit revisions, bounded 16-frame undo/redo, cancel, and canonical JSON restore are explicit. `reviewFreeformBlueprint` provides a non-spending feasibility quote for the current owner/stock revision; it does not reserve or lock inventory. Host review admission and CAS must bind the returned review and current exact draft to a single durable commit. `commitFreeformBlueprint` prepares exact next inventory and draft for that atomic write; it does not create an item, grant access, or reserve stock itself. Host placement/collision and persistent object identity remain host-owned. See ADR-0004.
