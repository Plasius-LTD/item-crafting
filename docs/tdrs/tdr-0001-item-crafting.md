# TDR-0001: Item Crafting Package Bootstrap Scope

## Summary

Bootstrap the item-crafting package with dual-module outputs, baseline CI, access-state contracts, docs, demo, and tests.

## Direction

The bootstrap should stop at authority-side access and readiness contracts.
Validate the copied readiness value before freezing so the returned record always
contains the boolean that passed validation. Reject malformed input without coercion.
