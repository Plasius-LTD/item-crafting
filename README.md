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
for add, remove, move and resize. Work only on the returned draft.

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
