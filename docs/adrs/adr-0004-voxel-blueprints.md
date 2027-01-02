# ADR 0004 – Canonical stock and reviewed voxel assemblies

The crafting package owns deterministic box solids on a millimetre lattice.
The trusted host chooses the pattern version, dimensions, edit tolerances,
material pitches, stock yields, allowed phrases and output. At most 32 parts,
16 materials and 32,768 occupied cells are accepted. Components require
positive face contact. Edge or corner contact cannot connect assemblies.
Intersections and off-grid edits are invalid. Required supports must remain.
Connectivity is a construction rule, not a mechanical strength simulation.

Bill each stock kind once by rounding up the total number of its cells
divided by its declared yield. There is no renderer, camera or LOD in this
calculation. Preserve exact origin and size for every returned cell.
A viewer may batch faces but must never derive requirements from triangles.

Draft operations return detached data and cannot debit anything. Explicit
confirmation recomputes the complete plan against trusted definitions,
compares the reviewed geometry and costs and delegates all stock settlement
to ADR 0003. Persistence, operation receipts, input consent, world placement,
and checking eligibility at commit remain the host's responsibility.

## Focused crafting mode

Keep draft geometry and its single-turn review local to the session.
Capture the input epoch before listening. Bind the draft to the owner,
stock revision, focus generation and tier. Changing modes or editing
invalidates review. A late command cannot confirm another draft. Inputs
carry no additional capabilities. Confirm returns only a proposed order.
The host retains persistence and access checks described above.

## Shared projection for in-world interaction (#65)

Preview and world placement must use the same canonical solids, stable component
identifiers and metre conversion, rather than each host rebuilding matrices
from the draft. Expose a pure projection of an inspected pattern and draft.
The host supplies a bounded world anchor, local pivot in millimetres and
optional integer quarter-turn about world Y. Exact part cuboids are the
intersection/query representation; material cells use the same basis and
scale for display. Return exact world bounds for camera framing. Component
instance IDs follow authored pattern order (not the selected draft order),
with an explicit caller-provided range so removing a part does not change
another part's pick ID. Render insets or camera actions cannot affect the
canonical occupied geometry, material counts, review or settlement.

Projection is not a command, permission, world-placement validator or
inventory mutation. Hosts own camera gestures, material tint, unit box mesh,
physics collision admission, durable placement and commit authorization.


## Authored component quarter-turns (#68)

A view turn must never masquerade as a physical assembly edit. Add an optional
strictly ordered author-declared set of absolute Y quarter turns for each
component, starting at zero. Default is zero; authored components define their
baseline material-local dimensions with no yaw. A checked draft may carry
`yawQuarterTurns` on a rotated part; canonical zero omits the property to
preserve existing JSON, review and legacy manufactured objects. The occupied
assembly-axis size remains the existing `size` field; check growth in the
authored local axes by swapping odd-turn width/depth before comparison.
Travel remains in the assembly axes. Rotate about the existing lattice-minimum
anchor, swapping occupied x/z dimensions on parity changes; use separately
approved moves for any desired repositioning. The author chooses allowed
orientations, extents and rates; no new balance rules or permissions are
introduced.

Re-inspect the entire assembly after each edit. Bounds, positive face contact,
intersection rejection, material pitch, explicit voxel count and ingredient
cost are derived from final occupied geometry. No fractional transform alters
volume or creates material. The reviewed representation binds nonzero yaw,
including square components with unchanged extent, so review and explicit
confirmation cannot authorize an older orientation. Old epoch, cancellation,
shortage, incomplete assembly and duplicate settlement continue to fail closed.
A host using new authored orientations must retain that field on the committed
object and restore it with the exact pattern. No change to external save
schemas or existing hosted patterns is part of this package.

The native projection composes part yaw with whole-placement yaw; local axes
and a signed corner offset fill the exact canonical occupied part and cell
bounds. The exact solid query and actual material-cell render use the same
basis, retaining immutable part IDs through rotation. Tests cover all four
part and placement turns, asymmetric growth and orientation-dependent
overlap/disconnection, material conservation, zero-turn roundtrip, legacy
review compatibility, malformed/undeclared turns, explicit review/epoch and
stock fences. Installed consumer uses a procedural GLB, actual released static
import/PVOX compile+validate and shell surface mesh with native batching and
exact box picking. A PVOX shell is a surface cache only, never authoritative
solid collision. No hosted activation, provider, save write or physical
handset claim.


## Author-approved local cutouts and exact occupancy queries (#70)

A selected component may have one trusted authored rectangular void in local
millimetres, snapped to its material pitch and contained within its baseline
volume. The player toggles only that authored void, not arbitrary new geometry.
Allow a full-baseline void declaration only when the author permits at least
one material-cell growth; enabling a cutout with no actual remainder is invalid.
An internally disconnected remainder is likewise invalid. Rotation transforms
the exact remaining local solids, and the cutout remains fixed relative to
the authored axes when growth adds material. No new material or pricing
rules, recipe, grant, provider or save schema.

Partition the full cuboid minus the approved void into at most six disjoint
rectangular remaining solids. Connectivity within the component and between
parts uses positive face contact of the actual remainder, and each pair of
pieces is checked for real overlap even if another pair touches. Thus a peg
can occupy empty mortise cells without overlap, while a peg that floats inside
without positive face contact cannot complete an assembly. Cross-pitch parts
use integer millimetre boxes for exact intersection/contact. The existing
canonical material count enumerates only occupied cells and rounds by
unchanged authored yield; preserve the 32,768-cell full-envelope budget,
including empty cells, before allocating occupancy. Canonical uncut parts
omit the flag and old review strings remain byte-for-byte unchanged, including
previously supported rotations. Active cutout review includes both exact
local origin and dimensions; changing the authored void after review cannot
settle. The committed part retains its active cutout flag. Persist exact
pattern version and use existing epoch, confirmation and stock CAS. No
material refund/debit during draft editing or cancellation.

For a shaped part, generate immutable binary occupancy from the disjoint
remainder in its local material grid, using the published VoxelChunk's actual
x + sizeX*(z + sizeZ*y) index order. A shaped projected solid retains one
stable authored part instance and its normalized local envelope transform,
with exact `queryOccupancy` (dimensions, pitch, mask) attached. It is not an
envelope collider. The projection fails closed without explicit
`cutoutQueries: true` consumer opt-in. True world bounds use actual occupied
material cells for shaped parts. Host uses published world-generator
`buildVoxelCollisionMesh` on this mask and existing native query geometry,
rather than adding a second mesh compiler or relying on shell PVOX / visual
LOD. The existing PVOX cell presentation and native part IDs remain valid.
Host still owns physics admission, actual query setup and persistence; no site
integration or automatic opt-in.

## Evidence

TDD tests began failing with no cutout operation. Validate a through-mortise
frame of 50 original material cells reduced to 32 (authored fixture cost 3→2),
mixed pitch peg insertion and positive inner material contact, incomplete
floating peg and actual overlap rejection, empty/disconnected/invalid lattice
cut, full-envelope budget, turn-local mask, occupied rather than envelope
bounds, stable IDs, opt-in enforcement, exact old-review compatibility,
edited-cutout stale review, stock/cancel/epoch/replay and descriptor controls.
Installed ESM and CJS package consumer uses the exact current VoxelChunk
collision builder and native query/batch. The frame yields 32 solids, 96
exposed faces and 576 native vertices, uncut-centre hit changes to a genuine
void miss, remaining frame keeps ID 101, inserted peg is ID 102, and a
rotated asymmetric hole moves while preserving local occupancy/cost.
Re-run the installed real procedural GLB→PVOX static shell→native surface
rotation proof as a regression; neither proof uses inferred shell collision,
new resource/asset access, provider calls, hosted flags or a save.

### Additive freeform workbench

A trusted game host may offer an explicit versioned finite workbench policy, not a user-defined recipe. It fixes catalogue rates, output/discipline/tier, bounds and 1–32 reserved slot IDs. A player may fill/remove individual cells or rectangular components, move/resize/turn any component and carve one local rectangular mortise. Compilation produces the existing canonical blueprint inspection/projection/recipe transition; no separate overlap, cell pricing or placement engine is introduced. Empty/disconnected drafts are permitted until review; the occupied geometry must be one positive-face-connected assembly with actual floor contact. No structural weight or stress claim is made. Local component voids remain subject to the existing connected-remainder rules and exact native occupancy opt-in.

Draft cursor and 16 immutable history frames are bound to a policy fingerprint and monotonic edit revision, including undo/redo/cancel. The host persists the canonical JSON draft and exact inventory together under its existing owner/revision compare-and-set and separate operation receipt. A quote binds owner, current stock revision, draft revision and exact geometry review; it is a non-spending feasibility check, not a durable material lock or admission grant. Trusted host must associate an explicit reviewed action and current workshop/placement with its CAS; a caller-supplied review is not an authorization token. No existing authored blueprint, recipe, price, or serialized record changes.
