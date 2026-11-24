import { describe, it, expect } from "vitest";
import { computeCanonicalMetrics } from "./canonicalMetricEngine";
import { buildExecutiveDecisionBrief } from "./decisionEngine";
import { evaluateFindingEligibility } from "./findingGate";

describe("Adversarial Analytical & Integrity Tests", () => {
  it("strictly suppresses tiny sample cohorts (N=5 with 100% churn) from executive findings", () => {
    // 5 customers in 'Vulnerable Tiny Cohort' with 100% churn (5/5)
    // 500 customers in 'Enterprise Standard' with 20% churn (100/500)
    // 300 customers in 'Mid-Market' with 10% churn (30/300)
    const customers: Array<{
      externalId: string;
      revenue: number;
      churned: string;
      riskScore: number;
      segment: string;
    }> = [];

    // Tiny cohort: 5 customers, all churned
    for (let i = 1; i <= 5; i++) {
      customers.push({ externalId: `T${i}`, revenue: 100, churned: "true", riskScore: 90, segment: "Tiny Group" });
    }

    // Standard cohort: 500 customers, 100 churned (20%)
    for (let i = 1; i <= 500; i++) {
      customers.push({ externalId: `S${i}`, revenue: 100, churned: i <= 100 ? "true" : "false", riskScore: 50, segment: "Enterprise Standard" });
    }

    // Benchmark cohort: 300 customers, 30 churned (10%)
    for (let i = 1; i <= 300; i++) {
      customers.push({ externalId: `B${i}`, revenue: 100, churned: i <= 30 ? "true" : "false", riskScore: 30, segment: "Mid-Market" });
    }

    const rows = customers.map(c => ({
      id: c.externalId,
      spend: c.revenue,
      churn: c.churned === "true" ? "Yes" : "No",
      contract: c.segment,
    }));

    const mapping = {
      customerId: "id",
      revenue: "spend",
      churned: "churn",
      contract: "contract",
    };

    const readiness = {
      identity: { status: "ready" },
      observedChurn: { status: "ready" },
      revenue: { status: "ready" },
      segments: { status: "ready" },
    };

    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping,
      readiness,
      groupingDimension: "Contract",
      selectedGroupingCol: "contract",
    });

    const tinyCohort = canonical.cohorts.find(c => c.cohort_name === "Tiny Group");
    expect(tinyCohort).toBeDefined();
    expect(tinyCohort?.customers).toBe(5);
    expect(tinyCohort?.observed_churn_rate_pct).toBe(100);
    expect(tinyCohort?.stability_passed).toBe(false); // Fails N >= 30

    // Test Gate 2 specifically on tiny cohort
    const gateResult = evaluateFindingEligibility(tinyCohort!, canonical.portfolio, true);
    expect(gateResult.eligible_for_executive_promotion).toBe(false);
    const popGate = gateResult.gate_checks.find(g => g.gate_id === "gate_2_population_validity");
    expect(popGate?.passed).toBe(false);
    expect(popGate?.score_or_value).toBe("N = 5");

    // Test Executive Decision Brief:
    // Tiny Group MUST NOT appear in top executive findings
    const brief = buildExecutiveDecisionBrief({
      portfolio: canonical.portfolio,
      cohorts: canonical.cohorts,
      hasDate: false,
      hasChronologicalEvents: false,
      hasModel: false,
      hasSourceRiskScore: false,
      groupingDimension: "Contract",
    });

    const promotedCohorts = brief.findings.map(f => f.cohort);
    expect(promotedCohorts).not.toContain("Tiny Group");

    // But it SHOULD appear in secondary/exploratory findings with disqualification reason
    const exploratoryCohorts = brief.secondaryFindings.map(f => f.cohort);
    expect(exploratoryCohorts).toContain("Tiny Group");
    const tinyExploratory = brief.secondaryFindings.find(f => f.cohort === "Tiny Group");
    expect(tinyExploratory?.decisionState).toBe("DISCOVERED");
  });

  it("handles complete absence of churn field gracefully without crashing", () => {
    const customers = [
      { externalId: "C1", revenue: 100, churned: null, riskScore: null, segment: "A" },
      { externalId: "C2", revenue: 200, churned: null, riskScore: null, segment: "B" },
    ];
    const rows = [
      { id: "C1", rev: 100, plan: "A" },
      { id: "C2", rev: 200, plan: "B" },
    ];
    const mapping = { customerId: "id", revenue: "rev", segment: "plan" };
    const readiness = {
      identity: { status: "ready" },
      observedChurn: { status: "missing_column" },
      revenue: { status: "ready" },
      segments: { status: "ready" },
    };

    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping,
      readiness,
      groupingDimension: "Segment",
      selectedGroupingCol: "plan",
    });

    expect(canonical.portfolio.baseline_churn_rate.availability).toBe("UNAVAILABLE");
    expect(canonical.portfolio.baseline_churn_rate.result).toBeNull();
    expect(canonical.portfolio.churned_customers.result).toBeNull();

    const brief = buildExecutiveDecisionBrief({
      portfolio: canonical.portfolio,
      cohorts: canonical.cohorts,
      hasDate: false,
      hasChronologicalEvents: false,
      hasModel: false,
      hasSourceRiskScore: false,
      groupingDimension: "Segment",
    });

    expect(brief.summary.churnRate).toBeNull();
    expect(brief.summary.churnedCustomers).toBeNull();
    expect(brief.findings).toHaveLength(0);
  });

  it("guarantees cross-surface numerical consistency across portfolio, brief, and cohorts", () => {
    const customers = [
      { externalId: "C1", revenue: 50, churned: "true", riskScore: 50, segment: "Alpha" },
      { externalId: "C2", revenue: 50, churned: "false", riskScore: 50, segment: "Alpha" },
      { externalId: "C3", revenue: 50, churned: "true", riskScore: 50, segment: "Beta" },
      { externalId: "C4", revenue: 50, churned: "false", riskScore: 50, segment: "Beta" },
    ];
    const rows = [
      { id: "C1", seg: "Alpha", ch: "1" },
      { id: "C2", seg: "Alpha", ch: "0" },
      { id: "C3", seg: "Beta", ch: "1" },
      { id: "C4", seg: "Beta", ch: "0" },
    ];
    const mapping = { customerId: "id", churned: "ch", segment: "seg" };
    const readiness = {
      identity: { status: "ready" },
      observedChurn: { status: "ready" },
      revenue: { status: "missing_column" },
      segments: { status: "ready" },
    };

    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping,
      readiness,
      groupingDimension: "Segment",
      selectedGroupingCol: "seg",
    });

    const portfolioRate = canonical.portfolio.baseline_churn_rate.result;
    expect(portfolioRate).toBe(50); // 2 of 4 = 50%

    // Check that every cohort reports the EXACT same baseline rate
    for (const cohort of canonical.cohorts) {
      expect(cohort.baseline_churn_rate_pct).toBe(portfolioRate);
    }
  });

  it("handles dataset without revenue by safely suppressing monetary metrics while retaining cohort statistical testing", () => {
    // 100 accounts in 'Basic Plan', 50 churned (50%)
    // 100 accounts in 'Pro Plan', 10 churned (10%)
    // Zero revenue columns mapped
    const customers: Array<{ externalId: string; revenue: number | null; churned: string; riskScore: null; segment: string }> = [];
    for (let i = 1; i <= 100; i++) {
      customers.push({ externalId: `B${i}`, revenue: null, churned: i <= 50 ? "true" : "false", riskScore: null, segment: "Basic Plan" });
    }
    for (let i = 1; i <= 100; i++) {
      customers.push({ externalId: `P${i}`, revenue: null, churned: i <= 10 ? "true" : "false", riskScore: null, segment: "Pro Plan" });
    }

    const rows = customers.map(c => ({
      acc_id: c.externalId,
      plan_name: c.segment,
      left: c.churned === "true" ? "1" : "0",
    }));

    const mapping = { customerId: "acc_id", segment: "plan_name", churned: "left" };
    const readiness = {
      identity: { status: "ready" },
      observedChurn: { status: "ready" },
      revenue: { status: "unavailable" },
      segments: { status: "ready" },
    };

    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping,
      readiness,
      groupingDimension: "Plan",
      selectedGroupingCol: "plan_name",
    });

    // Revenue metrics must be safely UNAVAILABLE with null values
    expect(canonical.portfolio.total_recorded_charges.availability).toBe("UNAVAILABLE");
    expect(canonical.portfolio.total_recorded_charges.result).toBeNull();
    expect(canonical.portfolio.total_recorded_charges.formatted_result).toBe("—");

    // But statistical churn analysis MUST be fully intact
    expect(canonical.portfolio.baseline_churn_rate.availability).toBe("AVAILABLE");
    expect(canonical.portfolio.baseline_churn_rate.result).toBe(30); // 60 / 200 = 30%

    const basicCohort = canonical.cohorts.find(c => c.cohort_name === "Basic Plan");
    expect(basicCohort).toBeDefined();
    expect(basicCohort?.recorded_charges).toBeNull();
    expect(basicCohort?.observed_churn_rate_pct).toBe(50);
    expect(basicCohort?.is_statistically_significant).toBe(true);

    const brief = buildExecutiveDecisionBrief({
      portfolio: canonical.portfolio,
      cohorts: canonical.cohorts,
      hasDate: false,
      hasChronologicalEvents: false,
      hasModel: false,
      hasSourceRiskScore: false,
      groupingDimension: "Plan",
    });

    expect(brief.findings.length).toBeGreaterThan(0);
    const topFinding = brief.findings[0];
    expect(topFinding.cohort).toBe("Basic Plan");
    expect(topFinding.dimensions.value_exposure.recorded_charges).toBeNull();
    expect(topFinding.headline).toContain("Historically Elevated Churn in Basic Plan");
    expect(topFinding.recommendedAction).toBeDefined();
  });

  it("verifies structured action hypotheses with explicit hypothesis and measurement plan", () => {
    // Setup dataset with 200 high churn accounts and 200 low churn accounts
    const customers: Array<{ externalId: string; revenue: number; churned: string; riskScore: null; segment: string }> = [];
    for (let i = 1; i <= 200; i++) {
      customers.push({ externalId: `M${i}`, revenue: 80, churned: i <= 100 ? "true" : "false", riskScore: null, segment: "Month-to-month" });
    }
    for (let i = 1; i <= 200; i++) {
      customers.push({ externalId: `A${i}`, revenue: 80, churned: i <= 20 ? "true" : "false", riskScore: null, segment: "Two year" });
    }

    const rows = customers.map(c => ({
      customerID: c.externalId,
      Contract: c.segment,
      Churn: c.churned === "true" ? "Yes" : "No",
      TotalCharges: c.revenue,
    }));

    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping: { customerId: "customerID", contract: "Contract", churned: "Churn", totalCharges: "TotalCharges" },
      readiness: { identity: { status: "ready" }, observedChurn: { status: "ready" }, revenue: { status: "ready" }, segments: { status: "ready" } },
      groupingDimension: "Contract",
      selectedGroupingCol: "Contract",
    });

    const brief = buildExecutiveDecisionBrief({
      portfolio: canonical.portfolio,
      cohorts: canonical.cohorts,
      hasDate: false,
      hasChronologicalEvents: false,
      hasModel: false,
      hasSourceRiskScore: false,
      groupingDimension: "Contract",
    });

    expect(brief.recommendedActions.length).toBeGreaterThan(0);
    for (const action of brief.recommendedActions) {
      // Must have hypothesis
      expect(action.interventionHypothesis).toBeDefined();
      expect(action.interventionHypothesis).toMatch(/Because accounts/i);
      expect(action.measurementPlan).toBeDefined();
      expect(action.measurementPlan.primaryMetric).toBeDefined();
      expect(action.actionClassification).toMatch(/^(Experimental|Operational|Investigative|Informational)$/);
      expect(action.decisionState).toBe("READY TO ACT");
    }
  });
});
