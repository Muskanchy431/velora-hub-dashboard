import { describe, expect, it } from "vitest";
import { buildActiveDatasetView } from "./activeDatasetView";

const readiness = {
  customerProfiles: { status: "ready", reason: "", requiredFields: [] },
  revenue: { status: "ready", reason: "", requiredFields: [] },
  segments: { status: "ready", reason: "", requiredFields: [] },
  journeys: { status: "unavailable", reason: "", requiredFields: [] },
  observedChurn: { status: "unavailable", reason: "", requiredFields: [] },
  predictions: { status: "unavailable", reason: "", requiredFields: [] },
  risk: { status: "unavailable", reason: "", requiredFields: [] },
  alerts: { status: "unavailable", reason: "", requiredFields: [] },
};

function dataset(id: number, name: string) {
  return { id, name, rowCount: 1, mappingJson: JSON.stringify({ customerId: "customer", revenue: "revenue", segment: "segment" }), readinessJson: JSON.stringify(readiness), activeAt: new Date(), fileKey: "", fileUrl: "", fileType: "text/csv", ownerOpenId: "test", status: "confirmed", columnProfileJson: null, qualityReportJson: null, createdAt: new Date(), updatedAt: new Date() } as any;
}

describe("active dataset view", () => {
  it("changes both analytics and customer directory when a replacement dataset becomes active", () => {
    const first = buildActiveDatasetView({ dataset: dataset(1, "first.csv"), customers: [{ externalId: "A", revenue: "100.00", segment: "Enterprise" }] as any, rows: [{ customer: "A", revenue: "100", segment: "Enterprise" }] });
    const replacement = buildActiveDatasetView({ dataset: dataset(2, "replacement.csv"), customers: [{ externalId: "B", revenue: "900.00", segment: "SMB" }, { externalId: "C", revenue: "200.00", segment: "SMB" }] as any, rows: [{ customer: "B", revenue: "900", segment: "SMB" }, { customer: "C", revenue: "200", segment: "SMB" }] });
    expect(first.dataset.id).toBe(1);
    expect(first.analytics.totalCustomers).toBe(1);
    expect(first.customerDirectory.map(customer => customer.externalId)).toEqual(["A"]);
    expect(replacement.dataset.id).toBe(2);
    expect(replacement.analytics.totalCustomers).toBe(2);
    expect(replacement.customerDirectory.map(customer => customer.externalId)).toEqual(["B", "C"]);
  });
});
