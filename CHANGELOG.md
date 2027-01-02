# Changelog

All notable changes to this project will be documented in this file.

## Unreleased

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.8.0] - 2027-01-02

- **Added**
  - Add an opt-in bounded freeform voxel workbench with stable component slots, exact native occupancy, revision-bound history and inventory review.

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.7.0] - 2027-01-02

- **Added**
  - Add opt-in lattice-safe physical component quarter-turns with material-local growth, orientation-bound review and exact native solid/cell projection (#68).
  - Add authored material-lattice mortise/notch cutouts with exact occupied geometry, real positive face contact, derived costs and native voxel-query opt-in (#70).

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.6.0] - 2027-01-02

- **Added**
  - Add a pure shared native voxel geometry projection with exact metre transforms, stable authored part pick IDs and camera-framing bounds (#65).

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.5.0] - 2026-12-31

- **Added**
  - Add scoped material shaping and combination previews for a reviewed blueprint order.

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.4.0] - 2026-12-31

- **Added**
  - Editable material voxel blueprints with explicit review, carpentry and revision-fenced inventory settlement (#60).

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.3.0] - 2026-12-30

- **Added**
  - Resolve a bounded, revision-checked recipe against authoritative inventory with exact consumed and produced rows (#57).

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.2.0] - 2026-12-27

- **Added**
  - (placeholder)

- **Changed**
  - The next pre-1.0 minor release requires a boolean `apprenticeshipReady` at runtime for access states and handoff contracts. Missing and non-boolean values now throw. TypeScript declarations and valid records are unchanged.

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.16] - 2026-12-13

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-12-13).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.15] - 2026-12-06

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-12-06).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.14] - 2026-11-29

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-11-29).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.13] - 2026-11-22

- Refresh supported npm dependency and security tooling baselines; preserve runtime API contracts (weekly maintenance, 2026-11-22).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.12] - 2026-10-25

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-10-25).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.11] - 2026-10-18

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-10-18).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.10] - 2026-10-11

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-10-11).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.9] - 2026-10-04

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-10-04).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.8] - 2026-09-27

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-09-27).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.7] - 2026-09-20

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-09-20).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.6] - 2026-09-13

### Changed
- Refresh compatible npm dependencies from the registry for the weekly dependency maintenance wave.


- **Added**
  - (placeholder)

- **Changed**
  - Bound npm publication to the exact prepared `main` commit after successful push-triggered CI.
  - (placeholder)

- **Fixed**
  - Added exact-commit CI dispatch and disabled package-manager cache finalization in both hosted validation jobs.
  - (placeholder)

- **Security**
  - Removed the npm write-token path, added a fail-closed npm 11.5.1-or-newer OIDC guard, and denied fork PR code access to reviewed CI.
  - Pinned patched transitive npm dependencies to clear the current audit baseline.
  - Moved reviewed CI to explicit GitHub-hosted runners while retaining the same-repository pull-request guard.
  - (placeholder)

## [0.1.5] - 2026-08-01

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - Reject malformed work-order timestamps and invalid handoff metadata before freezing item-crafting contracts.

- **Security**
  - Added fail-closed source and npm-package admission for the administrative contributor registry and pinned the CI/CD runtime to Node.js 24.18.0 LTS.
  - Updated the release dependency lock to resolve the current npm audit findings.
  - (placeholder)

## [0.1.4] - 2026-06-22

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.3] - 2026-06-22
- bootstrap `@plasius/item-crafting` from the schema package baseline with package governance, docs, tests, and demo scaffolding
- add privacy-safe crafting work-order contracts, rollout metadata for `isekai.training-progression.privacy-scale.enabled`, and validated workshop throughput assumptions
- add portable handoff and bounded retry contracts for apprenticeship-to-crafting authority boundaries


[0.1.3]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.3
[0.1.4]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.4
[0.1.5]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.5
[0.1.6]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.6
[0.1.7]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.7
[0.1.8]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.8
[0.1.9]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.9
[0.1.10]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.10
[0.1.11]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.11
[0.1.12]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.12
[0.1.13]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.13
[0.1.14]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.14
[0.1.15]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.15
[0.1.16]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.1.16
[0.2.0]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.2.0
[0.3.0]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.3.0
[0.4.0]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.4.0
[0.5.0]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.5.0
[0.6.0]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.6.0
[0.7.0]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.7.0
[0.8.0]: https://github.com/Plasius-LTD/item-crafting/releases/tag/v0.8.0
