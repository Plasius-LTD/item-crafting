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
