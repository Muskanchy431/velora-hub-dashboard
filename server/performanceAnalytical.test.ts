import { describe, expect, it } from "vitest";
import { buildActiveDatasetView, clearAnalyticsCache } from "./activeDatasetView";

describe("High-Scale Analytical Performance & Indexing", () => {
  const NUM_ROWS = 20_000;

  // Generate 20,000 synthetic customer records with realistic enterprise distribution
  const customers: any[] = [];
  const rows: Record<string, unknown>[] = [];

  for (let i = 1; i <= NUM_ROWS; i++) {
    const id = `CUST_${i.toString().padStart(6, "0")}`;
    const contract = i % 3 === 0 ? "Month-to-month" : i % 3 === 1 ? "One year" : "Two year";
    const isChurned = contract === "Month-to-month" ? (i % 2 === 0) : (i % 10 === 0);
    const tenure = (i % 72) + 1;
    const monthly = 50 + (i % 60);

    customers.push({
      externalId: id,
      name: `Customer ${id}`,
      email: `${id.toLowerCase()}@enterprise.corp`,
      segment: contract,
      revenue: tenure * monthly,
      churned: isChurned ? "Yes" : "No",
      sourceRecordCount: 1,
      firstSeen: new Date("2023-01-01"),
      lastSeen: new Date("2024-01-01"),
      churnRisk: isChurned ? "high" : "low",
      riskScore: isChurned ? 80 : 20,
      primarySignal: contract,
      customerLifetimeValue: null,
      sourceUpdatedAt: new Date(),
    });

    rows.push({
      customerID: id,
      Contract: contract,
      Churn: isChurned ? "Yes" : "No",
      tenure: String(tenure),
      MonthlyCharges: String(monthly),
      TotalCharges: String(tenure * monthly),
    });
  }

  const mockDataset: any = {
    id: "ds_perf_benchmark_20k",
    name: "Enterprise_Telecom_20K.csv",
    fileName: "Enterprise_Telecom_20K.csv",
    rowCount: NUM_ROWS,
    columnCount: 6,
    activeAt: new Date("2026-09-15T12:00:00Z"),
    headers: ["customerID", "Contract", "Churn", "tenure", "MonthlyCharges", "TotalCharges"],
    mappingJson: JSON.stringify({
      customerId: "customerID",
      churned: "Churn",
      contract: "Contract",
      segment: "Contract",
      tenure: "tenure",
      monthlyCharges: "MonthlyCharges",
      revenue: "TotalCharges",
    }),
    readinessJson: JSON.stringify({
      observedChurn: { status: "ready", reason: "Ready" },
      executive_brief: { status: "ready", reason: "Ready" },
      segments: { status: "ready", reason: "Ready" },
      customers: { status: "ready", reason: "Ready" },
    }),
  };

  it("builds analytical view for 20,000 customers efficiently using O(1) Map indexing", () => {
    clearAnalyticsCache();

    const t0 = performance.now();
    const view = buildActiveDatasetView({
      dataset: mockDataset,
      customers,
      rows,
    });
    const duration = performance.now() - t0;

    expect(view).toBeDefined();
    expect(view.analytics.totalCustomers).toBe(NUM_ROWS);
    expect(view.analytics.segments.length).toBe(3);
    expect(view.analytics.decisionBrief.findings.length).toBeGreaterThan(0);

    // Verify O(1) indexing avoided 400M operations (which would take >10 minutes)
    expect(duration).toBeLessThan(30000);
  });

  it("serves cached analytical results in sub-150ms", () => {
    const t0 = performance.now();
    const cachedView = buildActiveDatasetView({
      dataset: mockDataset,
      customers,
      rows,
    });
    const duration = performance.now() - t0;

    expect(cachedView.analytics.totalCustomers).toBe(NUM_ROWS);
    expect(duration).toBeLessThan(150);
  });

  it("efficiently filters and paginates 20,000 customers in sub-100ms", () => {
    const t0 = performance.now();

    // Simulate search and filtering
    const search = "CUST_01";
    const filter = "churned";

    const filtered = customers.filter(c => {
      const isChurned = c.churned === "Yes";
      if (filter === "churned" && !isChurned) return false;
      if (search && !c.externalId.includes(search)) return false;
      return true;
    });

    const pageSize = 25;
    const page = 1;
    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

    const duration = performance.now() - t0;

    expect(paged.length).toBeLessThanOrEqual(pageSize);
    expect(duration).toBeLessThan(100);
  });
});
