import { describe, it, expect } from "vitest";
import { computeCanonicalMetrics } from "./canonicalMetricEngine";

describe("Canonical Metric Engine", () => {
  const sampleCustomers = [
    { externalId: "C1", revenue: 100, churned: "true", riskScore: 85, segment: "Fiber Optic" },
    { externalId: "C2", revenue: 50, churned: "false", riskScore: 30, segment: "DSL" },
    { externalId: "C3", revenue: 80, churned: "true", riskScore: 75, segment: "Fiber Optic" },
    { externalId: "C4", revenue: 60, churned: "false", riskScore: 40, segment: "DSL" },
    { externalId: "C5", revenue: 120, churned: "false", riskScore: 50, segment: "Fiber Optic" },
  ];

  const sampleRows = [
    { id: "C1", charges: 100, churn: "Yes", segment: "Fiber Optic" },
    { id: "C2", charges: 50, churn: "No", segment: "DSL" },
    { id: "C3", charges: 80, churn: "Yes", segment: "Fiber Optic" },
    { id: "C4", charges: 60, churn: "No", segment: "DSL" },
    { id: "C5", charges: 120, churn: "No", segment: "Fiber Optic" },
  ];

  const sampleMapping = {
    customerId: "id",
    revenue: "charges",
    churned: "churn",
    segment: "segment",
  };

  const sampleReadiness = {
    identity: { status: "ready" },
    observedChurn: { status: "ready" },
    revenue: { status: "ready" },
    segments: { status: "ready" },
  };

  it("calculates canonical portfolio metrics with strict contracts", () => {
    const result = computeCanonicalMetrics({
      customers: sampleCustomers,
      rows: sampleRows,
      mapping: sampleMapping,
      readiness: sampleReadiness,
      groupingDimension: "Segment",
      selectedGroupingCol: "segment",
    });

    const portfolio = result.portfolio;

    // Total Customers
    expect(portfolio.total_customers.result).toBe(5);
    expect(portfolio.total_customers.evidence_type).toBe("SOURCE");
    expect(portfolio.total_customers.availability).toBe("AVAILABLE");
    expect(portfolio.total_customers.metric_id).toBe("metric_portfolio_total_customers");

    // Churned Customers
    expect(portfolio.churned_customers.result).toBe(2);
    expect(portfolio.churned_customers.denominator).toBe(5);
    expect(portfolio.churned_customers.evidence_type).toBe("DERIVED");

    // Baseline Churn Rate: 2 / 5 = 40%
    expect(portfolio.baseline_churn_rate.result).toBe(40);
    expect(portfolio.baseline_churn_rate.unit).toBe("percentage");

    // Total Charges: 100 + 50 + 80 + 60 + 120 = 410
    expect(portfolio.total_recorded_charges.result).toBe(410);
    expect(portfolio.average_customer_charges.result).toBe(410 / 5);

    // Predictive values must strictly require model
    expect(portfolio.predicted_churn_rate.availability).toBe("MODEL_REQUIRED");
    expect(portfolio.predicted_churn_rate.result).toBeNull();
    expect(portfolio.revenue_at_risk.availability).toBe("MODEL_REQUIRED");
    expect(portfolio.revenue_at_risk.result).toBeNull();
  });

  it("guarantees cross-cohort truth consistency against portfolio baseline", () => {
    const result = computeCanonicalMetrics({
      customers: sampleCustomers,
      rows: sampleRows,
      mapping: sampleMapping,
      readiness: sampleReadiness,
      groupingDimension: "Segment",
      selectedGroupingCol: "segment",
    });

    const baselineRate = result.portfolio.baseline_churn_rate.result;
    expect(baselineRate).toBe(40);

    // Fiber Optic: 3 customers, 2 churned -> 66.67% churn rate
    const fiber = result.cohorts.find(c => c.cohort_name === "Fiber Optic");
    expect(fiber).toBeDefined();
    expect(fiber?.customers).toBe(3);
    expect(fiber?.observed_churn_count).toBe(2);
    expect(fiber?.baseline_churn_rate_pct).toBe(baselineRate);
    expect(fiber?.observed_churn_rate_pct).toBeCloseTo(66.67, 1);
    expect(fiber?.churn_concentration_pct).toBe(100); // 2 of 2 total portfolio churns are in Fiber Optic

    // DSL: 2 customers, 0 churned -> 0% churn rate
    const dsl = result.cohorts.find(c => c.cohort_name === "DSL");
    expect(dsl).toBeDefined();
    expect(dsl?.customers).toBe(2);
    expect(dsl?.observed_churn_count).toBe(0);
    expect(dsl?.baseline_churn_rate_pct).toBe(baselineRate);
    expect(dsl?.observed_churn_rate_pct).toBe(0);
    expect(dsl?.churn_concentration_pct).toBe(0);
  });
});
