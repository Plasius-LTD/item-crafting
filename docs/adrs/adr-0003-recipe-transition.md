# ADR 0003 — Single inventory recipe transitions

Task #57 implements part of Plasius-LTD/plasius-ltd-site#2661 under Feature #2637. Existing isekai.item-crafting.enabled and the disabled hearthward.family-playtest.enabled remain host controls. There is no new permission, telemetry or service.

A recipe transforms one inventory. A simulated exchange with an artificial second inventory would introduce a second authority and would not represent consumption. Reuse @plasius/game-inventory 0.2.0 for stack validation, quantity bounds and capacity. Check access, ingredient availability, final quantities and final measured space on private copies. Only then return a complete successor and deltas. Do not write storage, persist profile identifiers, interpret client prices or trust a client workshop.

Limit validation to 256 recipes and 256 rows per side under existing inventory limits. Reject duplicate rows and zero quantities instead of merging ambiguous recipe costs. Require the resulting inventory to fit even when older content was already overfull. A multi-process host must atomically compare owner and revision, persist the new snapshot and record its operation receipt before emitting effects. Offline and reconnect tests must use the returned snapshot. The host can disable crafting and retain 0.2.0 without changing inventory serialization.
