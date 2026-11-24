import { describe, expect, it } from "vitest";
import { assessQuality, assessReadiness, deriveCustomers, profileDataset } from "./datasetPipeline";

const ibmTelcoRows = [
  { customerID: "7590-VHVEG", tenure: 1, Contract: "Month-to-month", MonthlyCharges: "29.85", TotalCharges: "29.85", Churn: "Yes" },
  { customerID: "5575-GNVDE", tenure: 34, Contract: "One year", MonthlyCharges: "56.95", TotalCharges: "1889.5", Churn: "No" },
];

const rows = [
  { customer_id: "C-001", customer_name: "Asha Rao", transaction_date: "2026-01-05", total_amount: "1,250", customer_segment: "Enterprise", churned: "no", risk_score: "82", order_id: "O-100" },
  { customer_id: "C-001", customer_name: "Asha Rao", transaction_date: "2026-02-05", total_amount: "500", customer_segment: "Enterprise", churned: "no", risk_score: "72", order_id: "O-101" },
  { customer_id: "C-002", customer_name: "Dev Iyer", transaction_date: "2026-02-17", total_amount: "300", customer_segment: "SMB", churned: "yes", risk_score: "45", order_id: "O-102" },
];

describe("dataset pipeline", () => {
  it("profiles semantic columns and suggests a customer identifier mapping", () => {
    const profile = profileDataset(rows);
    expect(profile.suggestedMapping).toMatchObject({ customerId: "customer_id", revenue: "total_amount", date: "transaction_date", churned: "churned" });
    expect(profile.columns.find(column => column.name === "total_amount")?.inferredType).toBe("number");
  });

  it("reports readiness from actual mapped fields without manufacturing prediction results", () => {
    const mapping = profileDataset(rows).suggestedMapping;
    const quality = assessQuality(rows, mapping);
    const readiness = assessReadiness(rows, mapping, quality);
    expect(quality).toMatchObject({ duplicateCustomerIds: 1, requiredMappingIssues: [] });
    expect(readiness.customerProfiles.status).toBe("ready");
    expect(readiness.revenue.status).toBe("ready");
    expect(readiness.predictions.status).toBe("unavailable");
  });

  it("maps IBM Telco evidence to supported concepts without inventing lifecycle or risk fields", () => {
    const profile = profileDataset(ibmTelcoRows);
    expect(profile.suggestedMapping).toMatchObject({ customerId: "customerID", tenure: "tenure", contract: "Contract", monthlyCharges: "MonthlyCharges", totalCharges: "TotalCharges", churned: "Churn" });
    expect(profile.suggestedMapping.lifecycleStage).toBeUndefined();
    expect(profile.suggestedMapping.riskScore).toBeUndefined();
    const quality = assessQuality(ibmTelcoRows, profile.suggestedMapping);
    const readiness = assessReadiness(ibmTelcoRows, profile.suggestedMapping, quality);
    expect(readiness.revenue.status).toBe("ready");
    expect(readiness.journeys.status).toBe("unavailable");
    const customers = deriveCustomers(ibmTelcoRows, profile.suggestedMapping);
    expect(customers[0]).toMatchObject({ externalId: "7590-VHVEG", segment: "Month-to-month", revenue: 29.85, churned: "true" });
  });

  it("derives a single customer entity from multiple source rows using the confirmed mapping", () => {
    const mapping = profileDataset(rows).suggestedMapping;
    const customers = deriveCustomers(rows, mapping);
    expect(customers).toHaveLength(2);
    expect(customers.find(customer => customer.externalId === "C-001")).toMatchObject({ revenue: 1750, orderCount: 2, riskScore: 77, sourceRecordCount: 2 });
  });
});
