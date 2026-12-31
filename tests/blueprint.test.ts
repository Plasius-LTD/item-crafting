import { it, expect } from "vitest";
import {
  describeBlueprintEdit,
  createCrafterSession,
  proposeBlueprint,
  editBlueprint,
  inspectBlueprint,
  commitBlueprint,
  type BlueprintPattern,
} from "../src/index.js";
const pattern: BlueprintPattern = {
  id: "stool-v1",
  descriptions: ["wooden stool", "oak stool"],
  output: "stool",
  discipline: "carpentry",
  minimumTier: "local",
  materials: [
    { kind: "oak", pitchMm: 20, voxelsPerUnit: 20 },
    { kind: "leather", pitchMm: 10, voxelsPerUnit: 400 },
  ],
  parts: [
    {
      id: "seat",
      kind: "oak",
      origin: [0, 400, 0],
      size: [400, 40, 400],
      required: true,
    },
    ...[0, 1, 2, 3].map((i) => ({
      id: "leg" + i,
      kind: "oak",
      origin: [i % 2 ? 340 : 20, 0, i > 1 ? 340 : 20] as const,
      size: [40, 400, 40] as const,
      required: true,
      travel: [20, 0, 20] as const,
      growth: [20, 0, 20] as const,
    })),
    {
      id: "pad",
      kind: "leather",
      origin: [0, 440, 0],
      size: [400, 10, 400],
      optional: true,
    },
  ],
};
const items = ["oak", "leather", "stool"].map((kind) => ({
  kind,
  units: 1,
  stackLimit: 100,
}));
const stock = {
  owner: "owner",
  capacity: 5,
  revision: 7,
  stock: [
    { kind: "oak", quantity: 60 },
    { kind: "leather", quantity: 5 },
  ],
};
const access = {
  discipline: "carpentry",
  workshopTier: "local",
  apprenticeshipReady: true,
} as const;
const draft = () =>
  proposeBlueprint([pattern], "Please make me a wooden stool.")!;
const inspect = (parts = draft()) => inspectBlueprint(pattern, parts);
const commit = (parts = draft(), expected = inspect(parts).review) =>
  commitBlueprint(pattern, parts, items, access, stock, {
    expectedRevision: 7,
    review: expected,
  });
it("proposes only one checked, affirmative authored design", () => {
  expect(draft()).toHaveLength(5);
  for (const text of [
    "do not make a wooden stool",
    "oak stool and pay",
    "",
    "delete",
    "x".repeat(240),
  ])
    expect(proposeBlueprint([pattern], text)).toBeNull();
  expect(proposeBlueprint([pattern, pattern], "oak stool")).toBeNull();
});
it("recomputes exact solids, material costs and feasibility before commit without spending", () => {
  const before = structuredClone(stock);
  const plan = inspect();
  expect(plan.voxels).toHaveLength(1120);
  expect(plan.ingredients).toEqual([{ kind: "oak", quantity: 56 }]);
  const three = editBlueprint(pattern, draft(), { type: "remove", id: "leg2" });
  expect(inspect(three).ingredients[0]!.quantity).toBe(52);
  expect(commit(three)).toEqual({ ok: false, reason: "incomplete" });
  const fixed = editBlueprint(pattern, three, { type: "add", id: "leg2" });
  expect(inspect(fixed).review).toEqual(plan.review);
  const padded = editBlueprint(pattern, fixed, { type: "add", id: "pad" });
  expect(inspect(padded).ingredients).toContainEqual({
    kind: "leather",
    quantity: 4,
  });
  expect(inspect(padded).voxels.filter((v) => v.sizeMm === 10)).toHaveLength(
    1600,
  );
  expect(commit(padded, plan.review)).toEqual({ ok: false, reason: "changed" });
  expect(stock).toEqual(before);
  const built = commit(padded);
  if (!built.ok) throw Error(built.reason);
  expect(built.inventory.stock).toContainEqual({ kind: "stool", quantity: 1 });
  expect(inspect(JSON.parse(JSON.stringify(built.object.parts))).review).toBe(
    inspect(padded).review,
  );
  expect(
    commitBlueprint(pattern, padded, items, access, built.inventory, {
      review: inspect(padded).review,
      expectedRevision: 7,
    }),
  ).toEqual({ ok: false, reason: "stale" });
});
it("supports constrained motion and resize, rejects invalid grids and forged parts", () => {
  const wider = editBlueprint(pattern, draft(), {
    type: "resize",
    id: "leg0",
    size: [60, 400, 40],
  });
  expect(inspect(wider).ingredients[0]!.quantity).toBe(58);
  const shifted = editBlueprint(pattern, wider, {
    type: "move",
    id: "leg0",
    origin: [0, 0, 20],
  });
  expect(inspect(shifted).review).not.toEqual(inspect(wider).review);
  for (const x of [-20, 1, 60, Infinity])
    expect(() =>
      editBlueprint(pattern, draft(), {
        type: "move",
        id: "leg0",
        origin: [x, 0, 20],
      }),
    ).toThrow();
  expect(() => inspect([...draft(), draft()[0]!])).toThrow();
  expect(() => inspect([{ ...draft()[0]!, id: "free" }])).toThrow();
});
it("refuses overlaps, disconnected work, outsize or invalid catalogues and arbitrary client costs", () => {
  const moved = (x: number): BlueprintPattern => ({
    ...pattern,
    parts: pattern.parts.map((p) =>
      p.id === "leg1" ? { ...p, origin: [x, 0, 20] } : p,
    ),
  });
  expect(() =>
    inspectBlueprint(
      moved(20),
      draft().map((p) => (p.id === "leg1" ? { ...p, origin: [20, 0, 20] } : p)),
    ),
  ).toThrow();
  expect(
    inspectBlueprint(
      moved(600),
      draft().map((p) =>
        p.id === "leg1" ? { ...p, origin: [600, 0, 20] } : p,
      ),
    ).complete,
  ).toBe(false);
  expect(() =>
    inspectBlueprint(
      { ...pattern, materials: [...pattern.materials, pattern.materials[0]!] },
      draft(),
    ),
  ).toThrow();
  expect(() =>
    inspectBlueprint(
      {
        ...pattern,
        materials: pattern.materials.map((m) => ({ ...m, pitchMm: 1 })),
      },
      draft(),
    ),
  ).toThrow();
  expect(() =>
    editBlueprint(pattern, draft(), { type: "add", id: "seat" }),
  ).toThrow();
  expect(() =>
    editBlueprint(pattern, draft(), { type: "remove", id: "pad" }),
  ).toThrow();
  expect(() =>
    editBlueprint(pattern, draft(), { type: "forge", id: "seat" } as never),
  ).toThrow();
  const fake = { ...draft()[0]!, cost: 0 };
  expect(() => inspect([fake])).toThrow();
  expect(() =>
    inspectBlueprint(
      { ...pattern, parts: [...pattern.parts, ...pattern.parts] },
      draft(),
    ),
  ).toThrow();
});
it("rechecks a shortage and apprenticeship without returning a manufactured object", () => {
  const request = { expectedRevision: 7, review: inspect().review };
  expect(
    commitBlueprint(
      pattern,
      draft(),
      items,
      access,
      { ...stock, stock: [] },
      request,
    ),
  ).toEqual({ ok: false, reason: "ingredients" });
  expect(
    commitBlueprint(
      pattern,
      draft(),
      items,
      { ...access, apprenticeshipReady: false },
      stock,
      request,
    ),
  ).toEqual({ ok: false, reason: "access" });
  expect(
    commitBlueprint(
      pattern,
      draft(),
      items,
      access,
      { ...stock, capacity: 2 },
      request,
    ),
  ).toEqual({ ok: false, reason: "capacity" });
});

it("permits only authored description edits and no financial commands", () => {
  const changes = [
    { words: "add a cushion", edit: { type: "add", id: "pad" } },
  ] as const;
  expect(
    inspect(
      describeBlueprintEdit(
        pattern,
        draft(),
        changes,
        "Please add a cushion!",
      )!,
    ).voxels,
  ).toHaveLength(2720);
  for (const words of ["do not add a cushion", "commit", "", "a".repeat(170)])
    expect(describeBlueprintEdit(pattern, draft(), changes, words)).toBeNull();
  expect(
    describeBlueprintEdit(
      pattern,
      draft(),
      [...changes, ...changes],
      "add a cushion",
    ),
  ).toBeNull();
});

it("loads only available components and confirms one reviewed combination in the originating scope", () => {
  const session = createCrafterSession(pattern, items);
  const now = { focus: 1, stock, access };
  const send = (words: string) => session.command(now, session.epoch(), words);
  expect(send("load oak").status).toBe("inactive");
  expect(send("don't enter crafter").status).toBe("unknown");
  expect(send("enter crafter").status).toBe("shaping");
  expect(send("load seat").plan?.parts).toHaveLength(1);
  expect(send("review").status).toBe("mode");
  expect(send("combination mode").status).toBe("combining");
  expect(send("review").status).toBe("incomplete");
  expect(send("load oak").plan?.parts).toHaveLength(5);
  expect(send("load leather").plan?.parts).toHaveLength(6);
  expect(send("load gold").status).toBe("unknown");
  expect(send("review").status).toBe("reviewed");
  const old = session.epoch();
  expect(send("material mode").status).toBe("shaping");
  expect(session.command(now, old, "confirm").status).toBe("stale");
  expect(send("combination mode").status).toBe("combining");
  expect(send("confirm").status).toBe("unreviewed");
  expect(send("review").status).toBe("reviewed");
  const accepted = send("confirm");
  expect(accepted.status).toBe("proposed");
  expect(accepted.order?.expectedRevision).toBe(7);
  expect(send("confirm").status).toBe("inactive");
  expect(stock.stock[0]?.quantity).toBe(60);
});

it("rejects shortage, changed focus, owner, access or inventory without carrying over a review", () => {
  const now = { focus: 1, stock, access };
  for (const next of [
    { ...now, focus: 2 },
    { ...now, stock: { ...stock, owner: "other" } },
    { ...now, stock: { ...stock, revision: 8 } },
    { ...now, access: { ...access, apprenticeshipReady: false } },
  ]) {
    const s = createCrafterSession(pattern, items);
    for (const t of ["enter crafter", "load oak", "combination mode", "review"])
      s.command(now, s.epoch(), t);
    expect(s.command(next, s.epoch(), "confirm").order).toBeUndefined();
    expect(s.command(now, s.epoch(), "confirm").order).toBeUndefined();
  }
  const s = createCrafterSession(pattern, items);
  s.command(now, 0, "enter crafter");
  expect(
    s.command({ ...now, stock: { ...stock, stock: [] } }, s.epoch(), "load oak")
      .status,
  ).toBe("ingredients");
  expect(s.command(now, s.epoch(), "cancel").plan).toBeUndefined();
});
it("keeps the loaded plan after failed shape edits, rechecks resources and refuses incompatible access", () => {
  const s = createCrafterSession(pattern, items);
  const now = { focus: 1, stock, access };
  const act = (input: Parameters<typeof s.command>[2]) =>
    s.command(now, s.epoch(), input);
  act("enter crafter");
  act("load oak");
  expect(act({ type: "move", id: "leg0", origin: [21, 0, 20] }).status).toBe(
    "invalid",
  );
  expect(
    act({ type: "move", id: "leg0", origin: [40, 0, 20] }).plan?.parts[1]
      ?.origin,
  ).toEqual([40, 0, 20]);
  act("combination mode");
  expect(act("review").status).toBe("reviewed");
  expect(
    s.command({ ...now, stock: { ...stock, stock: [] } }, s.epoch(), "confirm")
      .status,
  ).toBe("ingredients");
  expect(
    s.command({ ...now, stock: { ...stock, capacity: 0 } }, s.epoch(), "review")
      .order,
  ).toBeUndefined();
  expect(
    createCrafterSession({ ...pattern, minimumTier: "guild" }, items).command(
      now,
      0,
      "enter crafter",
    ).status,
  ).toBe("invalid");
});

it("preserves authored case and refuses ambiguous component commands", () => {
  const mixed = {
    ...pattern,
    materials: [{ ...pattern.materials[0]!, kind: "Oak" }],
    parts: pattern.parts
      .slice(0, 2)
      .map((p, i) => ({ ...p, id: i ? "Leg" : "Seat", kind: "Oak" })),
  };
  const now = {
    focus: 1,
    access,
    stock: { ...stock, stock: [{ kind: "Oak", quantity: 60 }] },
  };
  const s = createCrafterSession(mixed, items);
  s.command(now, 0, "enter crafter");
  expect(s.command(now, 1, "load Seat").plan?.parts[0]?.id).toBe("Seat");
  expect(s.command(now, 2, "load Oak").plan?.parts).toHaveLength(2);
  const ambiguous = createCrafterSession(
    { ...mixed, parts: [mixed.parts[0]!, { ...mixed.parts[1]!, id: "seat" }] },
    items,
  );
  ambiguous.command(now, 0, "enter crafter");
  expect(ambiguous.command(now, 1, "load seat").status).toBe("unknown");
});
