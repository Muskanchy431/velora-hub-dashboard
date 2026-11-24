import { describe, it, expect, beforeEach } from "vitest";
import { appRouter } from "./routers";
import { createContext } from "./_core/context";
import { SAMPLE_DATASETS } from "./sampleDatasets";
import { getActiveDataset, removeActiveDataset } from "./db";

describe("Universal Dataset Onboarding & Production Readiness", () => {
  const getCaller = async () => {
    const ctx = await createContext({ req: { headers: {} } as any, res: {} as any });
    return appRouter.createCaller(ctx);
  };

  beforeEach(async () => {
    // Ensure clean initial state before each test
    await removeActiveDataset();
  });

  it("1. Starts in clean uninitialized state without automatic dataset loading", async () => {
    const caller = await getCaller();
    await caller.dataset.remove();
    const active = await caller.dataset.active();
    expect(active).toBeNull();

    const dbActive = await getActiveDataset();
    expect(dbActive).toBeUndefined();

    const analytics = await caller.intelligence.activeAnalytics();
    expect(analytics).toBeNull();
  });

  it("2. Returns all 3 curated sample datasets with required metadata and limitations", async () => {
    const caller = await getCaller();
    const samples = await caller.dataset.sampleList();
    expect(samples).toHaveLength(3);

    const telco = samples.find((s) => s.id === "telco");
    expect(telco).toBeDefined();
    expect(telco?.title).toBe("IBM Telco Customer Churn");
    expect(telco?.approxRecordCount).toBe(7043);
    expect(telco?.limitation).toContain("The dataset contains an observed churn label");

    const retail = samples.find((s) => s.id === "retail");
    expect(retail).toBeDefined();
    expect(retail?.title).toBe("UCI Online Retail II");
    expect(retail?.limitation).toContain("This dataset does not contain an explicit churn label");

    const bank = samples.find((s) => s.id === "bank");
    expect(bank).toBeDefined();
    expect(bank?.title).toContain("UCI Bank Marketing");
    expect(bank?.approxRecordCount).toBe(41188);
    expect(bank?.limitation).toContain("term deposit");
  });

  it("3. Loads IBM Telco sample dataset deterministically and derives customers", async () => {
    const caller = await getCaller();
    const result = await caller.dataset.loadSample({ sampleId: "telco" });
    expect(result.rowCount).toBe(7043);
    expect(result.customerCount).toBe(7043);
    expect(result.readiness.customerProfiles.status).toBe("ready");
    expect(result.readiness.observedChurn.status).toBe("ready");

    const active = await caller.dataset.active();
    expect(active).not.toBeNull();
    expect(active?.rowCount).toBe(7043);

    const analytics = await caller.intelligence.activeAnalytics();
    expect(analytics?.analytics.totalCustomers).toBe(7043);
    expect(analytics?.analytics.churnRate).toBeGreaterThan(25);
    expect(analytics?.analytics.churnRate).toBeLessThan(28);
  });

  it("4. Successfully removes active dataset and returns platform to clean onboarding state", async () => {
    const caller = await getCaller();
    await caller.dataset.loadSample({ sampleId: "telco" });

    // Verify dataset is active
    expect(await caller.dataset.active()).not.toBeNull();

    // Remove active dataset
    const removeRes = await caller.dataset.remove();
    expect(removeRes.success).toBe(true);

    // Verify active dataset is now null
    const active = await caller.dataset.active();
    expect(active).toBeNull();

    const analytics = await caller.intelligence.activeAnalytics();
    expect(analytics).toBeNull();
  });

  it("5. Loads UCI Bank Marketing dataset with non-churn target governance", async () => {
    const caller = await getCaller();
    const result = await caller.dataset.loadSample({ sampleId: "bank" });
    expect(result.rowCount).toBe(41188);
    expect(result.customerCount).toBe(41188);

    // Churn must be unavailable with explicit explanatory disclosure
    expect(result.readiness.observedChurn.status).toBe("unavailable");
    expect(result.readiness.observedChurn.reason).toContain("term deposit");

    const analytics = await caller.intelligence.activeAnalytics();
    expect(analytics?.analytics.totalCustomers).toBe(41188);
    expect(analytics?.analytics.churnRate).toBeNull();
  });
});
