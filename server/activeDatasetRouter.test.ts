import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

let activeSnapshot: any;

vi.mock("./db", async importOriginal => {
  const actual = await importOriginal<typeof import("./db")>();
  return { ...actual, getActiveDatasetSnapshot: vi.fn(async () => activeSnapshot) };
});

const { appRouter } = await import("./routers");

function context(): TrpcContext {
  return {
    user: { id: 1, openId: "active-dataset-test", name: "Dataset Tester", email: null, loginMethod: "manus", role: "admin", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: {} as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

function snapshot(id: number, name: string, profiles: any[]) {
  return {
    dataset: { id, name, rowCount: profiles.length, mappingJson: JSON.stringify({ customerId: "customer", revenue: "revenue", segment: "segment" }), readinessJson: JSON.stringify({ customerProfiles: { status: "ready", reason: "", requiredFields: [] }, revenue: { status: "ready", reason: "", requiredFields: [] }, segments: { status: "ready", reason: "", requiredFields: [] }, journeys: { status: "unavailable", reason: "", requiredFields: [] }, observedChurn: { status: "unavailable", reason: "", requiredFields: [] }, predictions: { status: "unavailable", reason: "", requiredFields: [] }, risk: { status: "unavailable", reason: "", requiredFields: [] }, alerts: { status: "unavailable", reason: "", requiredFields: [] } }), activeAt: new Date() },
    customers: profiles,
    rows: profiles.map(profile => ({ customer: profile.externalId, revenue: profile.revenue, segment: profile.segment })),
  };
}

describe("active dataset procedures", () => {
  beforeEach(() => { activeSnapshot = snapshot(1, "first.csv", [{ externalId: "A", revenue: "100.00", segment: "Enterprise" }]); });

  it("returns analytics and directory outputs from the replacement active snapshot", async () => {
    const caller = appRouter.createCaller(context());
    const firstAnalytics = await caller.intelligence.activeAnalytics();
    const firstDirectory = await caller.intelligence.activeCustomerDirectory({ limit: 25 });
    activeSnapshot = snapshot(2, "replacement.csv", [{ externalId: "B", revenue: "900.00", segment: "SMB" }, { externalId: "C", revenue: "200.00", segment: "SMB" }]);
    const replacementAnalytics = await caller.intelligence.activeAnalytics();
    const replacementDirectory = await caller.intelligence.activeCustomerDirectory({ limit: 25 });
    expect(firstAnalytics?.dataset.id).toBe(1);
    expect(firstAnalytics?.analytics.totalCustomers).toBe(1);
    expect(firstDirectory.customers.map(customer => customer.externalId)).toEqual(["A"]);
    expect(replacementAnalytics?.dataset.id).toBe(2);
    expect(replacementAnalytics?.analytics.totalCustomers).toBe(2);
    expect(replacementDirectory.customers.map(customer => customer.externalId)).toEqual(["B", "C"]);
  });
});
