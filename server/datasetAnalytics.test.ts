import { describe, expect, it } from "vitest";
import { calculateActiveDatasetAnalytics } from "./datasetAnalytics";

const readiness = {
  customerProfiles: { status: "ready", reason: "", requiredFields: [] },
  revenue: { status: "ready", reason: "", requiredFields: [] },
  segments: { status: "ready", reason: "", requiredFields: [] },
  journeys: { status: "ready", reason: "", requiredFields: [] },
  observedChurn: { status: "ready", reason: "", requiredFields: [] },
  predictions: { status: "unavailable", reason: "", requiredFields: [] },
  risk: { status: "ready", reason: "", requiredFields: [] },
  alerts: { status: "unavailable", reason: "", requiredFields: [] },
} as const;

const customers = [
  { externalId: "C-001", revenue: "150.00", riskScore: "82.00", segment: "Enterprise", churned: "false", primarySignal: "Payment failure", lastObservedAt: new Date("2026-02-05"), firstObservedAt: new Date("2026-01-05") },
  { externalId: "C-002", revenue: "300.00", riskScore: "45.00", segment: "SMB", churned: "true", primarySignal: "Usage decline", lastObservedAt: new Date("2026-02-12"), firstObservedAt: new Date("2026-01-13") },
] as any;

const rows = [
  { customer: "C-001", date: "2026-01-05", stage: "Awareness", revenue: "100" },
  { customer: "C-001", date: "2026-02-05", stage: "Purchase", revenue: "50" },
  { customer: "C-002", date: "2026-01-13", stage: "Consideration", revenue: "300" },
  { customer: "C-003", date: "2026-02-17", stage: "Unknown state", revenue: "0" },
];

describe("active dataset calculations", () => {
  it("exposes 2D metric contracts, availability status, and truthful evidence states", () => {
    const result = calculateActiveDatasetAnalytics({
      customers,
      rows,
      mapping: { customerId: "customer", date: "date", lifecycleStage: "stage", revenue: "revenue", churned: "churned", riskScore: "risk" },
      readiness: readiness as any,
    });
    expect(result.totalRevenue).toBe(450);
    expect(result.metrics.totalCustomers).toMatchObject({
      evidence_type: "SOURCE",
      availability: "AVAILABLE",
      value: 2,
    });
    expect(result.metrics.revenueAtRisk).toMatchObject({
      evidence_type: "PREDICTION",
      availability: "MODEL_REQUIRED",
      value: null,
    });
    expect(result.journey.status).toBe("ready");
  });

  it("recalculates dashboard outputs when the active dataset input changes", () => {
    const first = calculateActiveDatasetAnalytics({
      customers,
      rows,
      mapping: { customerId: "customer", date: "date", lifecycleStage: "stage", revenue: "revenue", churned: "churned", riskScore: "risk" },
      readiness: readiness as any,
    });
    const replacement = calculateActiveDatasetAnalytics({
      customers: [{ externalId: "C-900", revenue: "900.00", riskScore: "15.00", segment: "New", churned: "false", lastObservedAt: new Date("2026-03-01"), firstObservedAt: new Date("2026-03-01") }] as any,
      rows: [{ customer: "C-900", date: "2026-03-01", stage: "Awareness", revenue: "900", segment: "New" }],
      mapping: { customerId: "customer", date: "date", lifecycleStage: "stage", revenue: "revenue", churned: "churned", riskScore: "risk", segment: "segment" },
      readiness: readiness as any,
    });
    expect(first.totalCustomers).toBe(2);
    expect(replacement.totalCustomers).toBe(1);
    expect(first.totalRevenue).toBe(450);
    expect(replacement.totalRevenue).toBe(900);
    expect(replacement.segments).toEqual([expect.objectContaining({ name: "New", customers: 1 })]);
  });
});
