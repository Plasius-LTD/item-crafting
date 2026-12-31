import { isWorkshopTier, rank } from "./discipline.js";
import type { ItemDefinition, StockSnapshot } from "@plasius/game-inventory";
import type { ItemCraftingAccessState } from "./index.js";
import {
  commitBlueprint,
  editBlueprint,
  inspectBlueprint,
  type BlueprintPattern,
  type BlueprintPart,
  type BlueprintEdit,
} from "./blueprint.js";

interface Context {
  readonly focus: number;
  readonly access: ItemCraftingAccessState;
  readonly stock: StockSnapshot;
}
type Mode = "shaping" | "combining";
type Plan = ReturnType<typeof inspectBlueprint>;
interface Response {
  readonly status:
    | Mode
    | "inactive"
    | "unknown"
    | "stale"
    | "ingredients"
    | "mode"
    | "incomplete"
    | "unreviewed"
    | "reviewed"
    | "proposed"
    | "cancelled"
    | "invalid";
  readonly plan?: Plan;
  readonly order?: {
    readonly expectedRevision: number;
    readonly review: string;
    readonly parts: readonly BlueprintPart[];
  };
}

/** One ephemeral work area. Capture epoch at the start of a voice/gesture turn.
 * A proposal still requires host authorization, commitBlueprint and durable CAS. */
export function createCrafterSession(
  pattern: BlueprintPattern,
  items: readonly ItemDefinition[],
) {
  let epoch = 0;
  let mode: Mode | undefined;
  let scope: string | undefined;
  let plan: Plan | undefined;
  let review: string | undefined;
  function clear(status: Response["status"]): Response {
    plan = undefined;
    review = undefined;
    mode = undefined;
    scope = undefined;
    return { status };
  }
  function command(
    { stock, access, focus }: Context,
    expected: number,
    input: string | BlueprintEdit,
  ): Response {
    if (expected !== epoch) return { status: "stale" };
    epoch++;
    const prior = review;
    review = undefined;
    const text =
      typeof input === "string"
        ? input.trim().toLowerCase().replace(/[.!]$/, "")
        : "";
    if (text === "cancel") return clear("cancelled");
    if (
      !Number.isSafeInteger(focus) ||
      focus < 0 ||
      !stock.owner ||
      !Number.isSafeInteger(stock.revision) ||
      stock.revision < 0 ||
      access.apprenticeshipReady !== true ||
      !isWorkshopTier(access.workshopTier) ||
      rank[access.workshopTier] < rank[pattern.minimumTier] ||
      access.discipline !== pattern.discipline
    )
      return clear("invalid");
    const key = JSON.stringify([
      focus,
      stock.owner,
      stock.revision,
      access.workshopTier,
    ]);
    if (scope !== undefined && scope !== key) return clear("stale");
    if (text === "enter crafter") {
      scope = key;
      mode = "shaping";
      plan = inspectBlueprint(pattern, []);
      return { status: mode, plan };
    }
    if (!mode || !plan)
      return {
        status:
          text.startsWith("load ") || text === "confirm"
            ? "inactive"
            : "unknown",
      };
    if (text === "combination mode" || text === "material mode") {
      mode = text === "material mode" ? "shaping" : "combining";
      return { status: mode, plan };
    }
    if (text === "review" || text === "confirm") {
      if (mode !== "combining") return { status: "mode" };
      if (plan.parts.length < 2 || !plan.complete)
        return { status: "incomplete" };
      if (text === "confirm" && prior !== plan.review)
        return { status: "unreviewed" };
      const order = {
        expectedRevision: stock.revision,
        review: plan.review,
        parts: plan.parts,
      };
      const result = commitBlueprint(
        pattern,
        plan.parts,
        items,
        access,
        stock,
        order,
      );
      if (!result.ok)
        return {
          status: result.reason === "ingredients" ? "ingredients" : "invalid",
        };
      if (text === "review") {
        review = plan.review;
        return { status: "reviewed", plan };
      }
      clear("proposed");
      return { status: "proposed", order };
    }
    try {
      let next = plan.parts;
      if (typeof input !== "string") {
        next = editBlueprint(pattern, next, input);
      } else {
        const byPart = pattern.parts.filter(
          (p) => text === "load " + p.id.toLowerCase(),
        );
        const byMaterial = pattern.parts.filter(
          (p) => text === "load " + p.kind.toLowerCase(),
        );
        const matches = byPart.length ? byPart : byMaterial;
        if (
          !matches.length ||
          byPart.length > 1 ||
          (byPart.length && byMaterial.length) ||
          new Set(byMaterial.map((p) => p.kind)).size > 1
        )
          return { status: "unknown" };
        for (const p of matches)
          if (!next.some((row) => row.id === p.id))
            next = editBlueprint(pattern, next, { type: "add", id: p.id });
      }
      const preview = inspectBlueprint(pattern, next);
      for (const needed of preview.ingredients) {
        const rows = stock.stock.filter((p) => p.kind === needed.kind);
        if (
          rows.length !== 1 ||
          !Number.isSafeInteger(rows[0]!.quantity) ||
          rows[0]!.quantity < needed.quantity
        )
          return { status: "ingredients" };
      }
      plan = preview;
      return { status: mode, plan };
    } catch {
      return { status: "invalid" };
    }
  }
  return Object.freeze({ epoch: () => epoch, command });
}
