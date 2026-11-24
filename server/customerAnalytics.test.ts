import { describe, expect, it } from "vitest";
import { buildImportedCustomerAnalytics } from "./customerAnalytics";

describe("imported customer analytics", () => {
  it("maps customer profiles into segments, lifecycle funnel values, risk bands, and drivers", () => {
    const result = buildImportedCustomerAnalytics([
      { externalId: "C-01", segment: "Enterprise", lifecycleStage: "Retention", riskScore: 82, customerLifetimeValue: 8500, primarySignal: "Payment failures" },
      { externalId: "C-02", segment: "SMB", lifecycleStage: "Activation", riskScore: 42, customerLifetimeValue: 1200, primarySignal: "Usage decline" },
      { externalId: "C-03", segment: "Enterprise", lifecycleStage: "Purchase", riskScore: 20, customerLifetimeValue: 3200, primarySignal: "Payment failures" },
    ]);
    expect(result).toMatchObject({ hasData: true, totalCustomers: 3, totalRevenue: 12900, highRiskCustomers: 1 });
    expect(result.segments[0]).toMatchObject({ name: "Enterprise", customers: 2, revenue: 11700 });
    expect(result.journey).toMatchObject({ hasLifecycleData: true, knownStageCustomers: 3 });
    expect(result.journey.stages.map(stage => stage.customers)).toEqual([3, 3, 3, 2, 1]);
    expect(result.predictions.riskBands.map(band => band.customers)).toEqual([1, 0, 1, 0, 1]);
    expect(result.predictions.drivers[0]).toMatchObject({ name: "Payment failures", customers: 2 });
  });
});
