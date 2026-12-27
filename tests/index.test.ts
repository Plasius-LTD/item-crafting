import {
  ITEM_CRAFTING_FEATURE_FLAG_ID,
  ITEM_CRAFTING_PRIVACY_SCALE_FEATURE_FLAG_ID,
  createHandoffRetryPolicy,
  createItemCraftingAccessState,
  createItemCraftingHandoffContract,
  createItemCraftingThroughputAssumptions,
  createItemCraftingWorkOrderRecord,
  createPortableHandoffHost,
  defaultItemCraftingThroughputAssumptions,
  isItemCraftingDiscipline,
  isWorkshopTier,
  itemCraftingFieldPolicies,
  itemCraftingPrivacyScaleRollout,
  packageDescriptor,
} from "../src/index.js";

describe("@plasius/item-crafting", () => {
  it("exports the package descriptor", () => {
    expect(packageDescriptor.packageName).toBe("@plasius/item-crafting");
    expect(packageDescriptor.featureFlagId).toBe(ITEM_CRAFTING_FEATURE_FLAG_ID);
  });

  it("creates item-crafting access state", () => {
    const state = createItemCraftingAccessState({
      apprenticeshipReady: true,
      discipline: "smithing",
      workshopTier: "local",
    });

    expect(state.discipline).toBe("smithing");
  });

  it("supports additional access-state and handoff host variants", () => {
    expect(
      createItemCraftingAccessState({
        apprenticeshipReady: false,
        discipline: "tailoring",
        workshopTier: "academy",
      }).workshopTier
    ).toBe("academy");

    const host = createPortableHandoffHost({
      hostId: "training-browser",
      runtime: "browser",
      transport: "in-process",
      capabilityFlags: ["academy-linked"],
    });

    expect(host.runtime).toBe("browser");
    expect(host.transport).toBe("in-process");
  });

  it("rejects invalid item-crafting access-state payloads", () => {
    expect(() =>
      createItemCraftingAccessState({
        apprenticeshipReady: true,
        discipline: "invalid" as never,
        workshopTier: "local",
      })
    ).toThrow("discipline must be a supported item-crafting discipline");

    expect(() =>
      createItemCraftingAccessState({
        apprenticeshipReady: true,
        discipline: "smithing",
        workshopTier: "invalid" as never,
      })
    ).toThrow("workshopTier must be a supported workshop tier");
  });

  it("exports the privacy and scale rollout metadata", () => {
    expect(itemCraftingPrivacyScaleRollout.featureFlagId).toBe(
      ITEM_CRAFTING_PRIVACY_SCALE_FEATURE_FLAG_ID
    );
    expect(itemCraftingPrivacyScaleRollout.envOverride).toBe(
      "ITEM_CRAFTING_PRIVACY_SCALE_ENABLED"
    );
  });

  it("documents a minimized work-order field policy", () => {
    expect(itemCraftingFieldPolicies).toEqual([
      expect.objectContaining({
        field: "crafterSubjectId",
        sensitivity: "pseudonymous",
      }),
      expect.objectContaining({
        field: "workshopId",
      }),
      expect.objectContaining({
        field: "discipline",
      }),
      expect.objectContaining({
        field: "workshopTier",
      }),
      expect.objectContaining({
        field: "updatedAtIso",
        retention: "short-lived",
      }),
    ]);
  });

  it("creates a minimal work-order record", () => {
    const record = createItemCraftingWorkOrderRecord({
      crafterSubjectId: "crafter-sub-1",
      workshopId: "workshop-1",
      discipline: "smithing",
      workshopTier: "guild",
      updatedAtIso: "2026-05-20T00:00:00.000Z",
    });

    expect(record.workshopTier).toBe("guild");
  });

  it("strips non-contract fields from work-order records", () => {
    const record = createItemCraftingWorkOrderRecord({
      crafterSubjectId: "crafter-sub-1",
      workshopId: "workshop-1",
      discipline: "smithing",
      workshopTier: "guild",
      updatedAtIso: "2026-05-20T00:00:00.000Z",
      profileName: "should-not-survive",
      notes: "free-form private note",
    } as never);

    expect(Object.keys(record).sort()).toEqual([
      "crafterSubjectId",
      "discipline",
      "updatedAtIso",
      "workshopId",
      "workshopTier",
    ]);
    expect("profileName" in record).toBe(false);
    expect("notes" in record).toBe(false);
  });

  it("rejects blank work-order identifiers", () => {
    expect(() =>
      createItemCraftingWorkOrderRecord({
        crafterSubjectId: " ",
        workshopId: "workshop-1",
        discipline: "smithing",
        workshopTier: "guild",
        updatedAtIso: "2026-05-20T00:00:00.000Z",
      })
    ).toThrow("crafterSubjectId must be a non-empty string");

    expect(() =>
      createItemCraftingWorkOrderRecord({
        crafterSubjectId: "crafter-sub-1",
        workshopId: "",
        discipline: "smithing",
        workshopTier: "guild",
        updatedAtIso: "2026-05-20T00:00:00.000Z",
      })
    ).toThrow("workshopId must be a non-empty string");
  });

  it("rejects unsupported discipline or workshop tiers", () => {
    expect(isItemCraftingDiscipline("alchemy")).toBe(true);
    expect(isItemCraftingDiscipline("invalid")).toBe(false);
    expect(isWorkshopTier("academy")).toBe(true);
    expect(isWorkshopTier("invalid")).toBe(false);

    expect(() =>
      createItemCraftingWorkOrderRecord({
        crafterSubjectId: "crafter-sub-1",
        workshopId: "workshop-1",
        discipline: "invalid" as never,
        workshopTier: "guild",
        updatedAtIso: "2026-05-20T00:00:00.000Z",
      })
    ).toThrow("discipline must be a supported item-crafting discipline");

    expect(() =>
      createItemCraftingWorkOrderRecord({
        crafterSubjectId: "crafter-sub-1",
        workshopId: "workshop-1",
        discipline: "smithing",
        workshopTier: "invalid" as never,
        updatedAtIso: "2026-05-20T00:00:00.000Z",
      })
    ).toThrow("workshopTier must be a supported workshop tier");
  });

  it("rejects malformed work-order timestamps", () => {
    expect(() =>
      createItemCraftingWorkOrderRecord({
        crafterSubjectId: "crafter-sub-1",
        workshopId: "workshop-1",
        discipline: "smithing",
        workshopTier: "guild",
        updatedAtIso: "2026-02-31T00:00:00.000Z",
      })
    ).toThrow("updatedAtIso must be an ISO-8601 timestamp");

    expect(() =>
      createItemCraftingWorkOrderRecord({
        crafterSubjectId: "crafter-sub-1",
        workshopId: "workshop-1",
        discipline: "smithing",
        workshopTier: "guild",
        updatedAtIso: "not-a-date",
      })
    ).toThrow("updatedAtIso must be an ISO-8601 timestamp");
  });

  it("validates positive throughput assumptions", () => {
    expect(defaultItemCraftingThroughputAssumptions.maxConcurrentWorkOrders).toBe(
      4_000
    );

    const throughputAssumptions = createItemCraftingThroughputAssumptions({
      maxConcurrentWorkOrders: 5_000,
      maxWorkshopDispatchesPerMinute: 20_000,
      maxCraftingEventsPerMinute: 35_000,
    });

    expect(throughputAssumptions.maxCraftingEventsPerMinute).toBe(35_000);
    expect(() =>
      createItemCraftingThroughputAssumptions({
        maxConcurrentWorkOrders: 0,
        maxWorkshopDispatchesPerMinute: 20_000,
        maxCraftingEventsPerMinute: 35_000,
      })
    ).toThrow("maxConcurrentWorkOrders must be a positive safe integer");
  });

  it("creates portable handoff hosts", () => {
    const host = createPortableHandoffHost({
      hostId: "authority-worker-a",
      runtime: "worker",
      transport: "queue",
      capabilityFlags: ["replay-safe"],
    });

    expect(host.transport).toBe("queue");
    expect(() => {
      (host.capabilityFlags as string[]).push("mutate");
    }).toThrow();
  });

  it("rejects invalid portable handoff hosts", () => {
    expect(() =>
      createPortableHandoffHost({
        hostId: "",
        runtime: "worker",
        transport: "queue",
        capabilityFlags: ["replay-safe"],
      })
    ).toThrow("hostId must be a non-empty string");

    expect(() =>
      createPortableHandoffHost({
        hostId: "authority-worker-a",
        runtime: "desktop" as never,
        transport: "queue",
        capabilityFlags: ["replay-safe"],
      })
    ).toThrow("runtime must be a supported handoff runtime");

    expect(() =>
      createPortableHandoffHost({
        hostId: "authority-worker-a",
        runtime: "server",
        transport: "telepathy" as never,
        capabilityFlags: ["replay-safe"],
      })
    ).toThrow("transport must be a supported handoff transport");

    expect(() =>
      createPortableHandoffHost({
        hostId: "authority-worker-a",
        runtime: "server",
        transport: "http",
        capabilityFlags: [" "],
      })
    ).toThrow("capabilityFlags entry must be a non-empty string");
  });

  it("creates bounded retry policy metadata", () => {
    const policy = createHandoffRetryPolicy({
      timeoutMs: 1250,
      maxAttempts: 3,
      retryableFailureCodes: ["CRAFTING_TIMEOUT"],
      terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
    });

    expect(policy.maxAttempts).toBe(3);
    expect(Object.isFrozen(policy)).toBe(true);
  });

  it("rejects invalid handoff retry policies", () => {
    expect(() =>
      createHandoffRetryPolicy({
        timeoutMs: 0,
        maxAttempts: 3,
        retryableFailureCodes: ["CRAFTING_TIMEOUT"],
        terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
      })
    ).toThrow("timeoutMs must be a positive safe integer");

    expect(() =>
      createHandoffRetryPolicy({
        timeoutMs: 1250,
        maxAttempts: 0,
        retryableFailureCodes: ["CRAFTING_TIMEOUT"],
        terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
      })
    ).toThrow("maxAttempts must be a positive safe integer");

    expect(() =>
      createHandoffRetryPolicy({
        timeoutMs: 1250,
        maxAttempts: 3,
        retryableFailureCodes: [""],
        terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
      })
    ).toThrow("retryableFailureCodes entry must be a non-empty string");

    expect(() =>
      createHandoffRetryPolicy({
        timeoutMs: 1250,
        maxAttempts: 3,
        retryableFailureCodes: ["CRAFTING_TIMEOUT"],
        terminalFailureCodes: [""],
      })
    ).toThrow("terminalFailureCodes entry must be a non-empty string");

    expect(() =>
      createHandoffRetryPolicy({
        timeoutMs: 1250,
        maxAttempts: 3,
        retryableFailureCodes: "CRAFTING_TIMEOUT" as never,
        terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
      })
    ).toThrow("retryableFailureCodes must be an array of non-empty strings");
  });

  const access = { discipline: "alchemy", workshopTier: "guild" } as const;
  const handoff = {
    ...access,
    handoffId: "handoff-1",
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
    retryPolicy: {
      timeoutMs: 1250,
      maxAttempts: 3,
      retryableFailureCodes: ["CRAFTING_TIMEOUT"],
      terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
    },
  } as const;

  it.each([true, false])("preserves apprenticeshipReady=%s in frozen records", (apprenticeshipReady) => {
    const state = createItemCraftingAccessState({ ...access, apprenticeshipReady });
    const contract = createItemCraftingHandoffContract({ ...handoff, apprenticeshipReady });

    for (const record of [state, contract]) {
      expect(record.apprenticeshipReady).toBe(apprenticeshipReady);
      expect(Object.isFrozen(record)).toBe(true);
    }
    expect(contract.targetHost.runtime).toBe("worker");
    expect(contract.retryPolicy.timeoutMs).toBe(1250);
  });

  it.each([
    {},
    { apprenticeshipReady: undefined },
    { apprenticeshipReady: null },
    { apprenticeshipReady: 0 },
    { apprenticeshipReady: 1 },
    { apprenticeshipReady: "false" },
    { apprenticeshipReady: {} },
    { apprenticeshipReady: [] },
  ])("rejects invalid apprenticeship readiness %j", (fields) => {
    const message = "apprenticeshipReady must be a boolean";
    expect.soft(() =>
      createItemCraftingAccessState({ ...access, ...fields } as never)
    ).toThrow(message);
    expect.soft(() =>
      createItemCraftingHandoffContract({ ...handoff, ...fields } as never)
    ).toThrow(message);
  });

  it("rejects invalid item-crafting handoff contracts", () => {
    expect(() =>
      createItemCraftingHandoffContract({
        handoffId: "",
        apprenticeshipReady: true,
        discipline: "alchemy",
        workshopTier: "guild",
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
        retryPolicy: {
          timeoutMs: 1250,
          maxAttempts: 3,
          retryableFailureCodes: ["CRAFTING_TIMEOUT"],
          terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
        },
      })
    ).toThrow("handoffId must be a non-empty string");

    expect(() =>
      createItemCraftingHandoffContract({
        handoffId: "handoff-2",
        apprenticeshipReady: true,
        discipline: "unknown" as never,
        workshopTier: "guild",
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
        retryPolicy: {
          timeoutMs: 1250,
          maxAttempts: 3,
          retryableFailureCodes: ["CRAFTING_TIMEOUT"],
          terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
        },
      })
    ).toThrow("discipline must be a supported item-crafting discipline");

    expect(() =>
      createItemCraftingHandoffContract({
        handoffId: "handoff-2",
        apprenticeshipReady: true,
        discipline: "alchemy",
        workshopTier: "invalid" as never,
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
        retryPolicy: {
          timeoutMs: 1250,
          maxAttempts: 3,
          retryableFailureCodes: ["CRAFTING_TIMEOUT"],
          terminalFailureCodes: ["APPRENTICESHIP_MISSING"],
        },
      })
    ).toThrow("workshopTier must be a supported workshop tier");
  });
});
