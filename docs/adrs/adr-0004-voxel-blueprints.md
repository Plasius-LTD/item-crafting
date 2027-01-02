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
