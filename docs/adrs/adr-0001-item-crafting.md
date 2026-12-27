# ADR-0001: Item Crafting Package Boundary

## Status

Accepted

## Context

Item crafting needs an apprenticeship-gated authority boundary outside the Player System guidance layer.

## Decision

`@plasius/item-crafting` will own item-crafting access contracts and authority-side readiness metadata.

Access and handoff factories validate the required boolean `apprenticeshipReady`
before freezing each record. Hosts decide whether the apprenticeship is complete
and whether crafting is allowed. They retain remote rollout and rollback through
`isekai.item-crafting.enabled` and the inherited privacy baseline through
`isekai.training-progression.privacy-scale.enabled`. Disabling rollout does
not bypass validation or add an entitlement.

## Consequences

- Item-crafting authority stays explicit.
- Apprenticeship-derived access can be reused by host runtimes.
- Future crafting execution logic has a package home.
