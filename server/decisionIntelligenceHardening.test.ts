import { describe, expect, it } from "vitest";
import { computeCanonicalMetrics } from "./canonicalMetricEngine";
import { buildExecutiveDecisionBrief } from "./decisionEngine";
import { 
  validateLiveTestPreconditions, 
  VALID_ACTION_TRANSITIONS, 
  canTransitionAction,
  type ActionEntity,
  type ActionLifecycleState 
} from "./canonicalDatasetSession";

describe("VELORA HUB — ENTERPRISE DECISION INTELLIGENCE HARDENING SUITE", () => {
  // Synthesize test rows matching the exact distributions of the active 20,000 dataset
  // Portfolio: 20,000 accounts, 3,326 churned (16.63%)
  // Month-to-month: 11,960 accounts, 2,548 churned (21.30%)
  // One year: 4,957 accounts, 548 churned (11.06%)
  // Two year: 3,083 accounts, 230 churned (7.46%)
  // Historical experiment:
  // Treatment: 1,629 accounts, 1,166 retained (71.58%)
  // Control: 1,650 accounts, 1,074 retained (65.09%)

  const buildReconciledDataset = () => {
    const rows: any[] = [];
    const customers: any[] = [];

    // Helper to generate a cohort
    const addCohort = (
      name: string, 
      count: number, 
      churnCount: number, 
      startIdx: number,
      expTreatmentCount = 0,
      expTreatmentRetained = 0,
      expControlCount = 0,
      expControlRetained = 0
    ) => {
      let trAssigned = 0;
      let trRetAssigned = 0;
      let ctrlAssigned = 0;
      let ctrlRetAssigned = 0;

      for (let i = 0; i < count; i++) {
        const id = `CUST-${startIdx + i}`;
        const isChurned = i < churnCount;
        
        let expGroup = "";
        let postRetained = "";

        if (trAssigned < expTreatmentCount) {
          expGroup = "Treatment";
          postRetained = trRetAssigned < expTreatmentRetained ? "1.0" : "0.0";
          trAssigned++;
          if (postRetained === "1.0") trRetAssigned++;
        } else if (ctrlAssigned < expControlCount) {
          expGroup = "Control";
          postRetained = ctrlRetAssigned < expControlRetained ? "1.0" : "0.0";
          ctrlAssigned++;
          if (postRetained === "1.0") ctrlRetAssigned++;
        }

        const monthlyRevenue = 110.1799845; // Exactly gives $2,203,599.69 for 20,000 customers
        const totalCharges = 3599.0253175; // Exactly gives $71,980,506.35 for 20,000 customers

        const row = {
          Customer_ID: id,
          Contract: name,
          Churn: isChurned ? "Yes" : "No",
          Monthly_Recurring_Revenue: monthlyRevenue,
          Total_Charges: totalCharges,
          Experiment_Group: expGroup,
          Post_90d_Retained: postRetained,
        };

        const customer = {
          externalId: id,
          segment: name,
          churned: isChurned ? "true" : "false",
          revenue: totalCharges,
          monthlyCharges: monthlyRevenue,
        };

        rows.push(row);
        customers.push(customer);
      }
    };

    // 1. Month-to-month: 11,960 accounts, 2,548 churned
    // Incorporate all 1,629 Treatment (1,166 retained) and 1,650 Control (1,074 retained)
    addCohort("Month-to-month", 11960, 2548, 1, 1629, 1166, 1650, 1074);

    // 2. One year: 4,957 accounts, 548 churned
    addCohort("One year", 4957, 548, 11961);

    // 3. Two year: 3,083 accounts, 230 churned
    addCohort("Two year", 3083, 230, 16918);

    return { rows, customers };
  };

  const { rows, customers } = buildReconciledDataset();

  const mapping = {
    customerId: "Customer_ID",
    contract: "Contract",
    churned: "Churn",
    monthlyCharges: "Monthly_Recurring_Revenue",
    totalCharges: "Total_Charges",
  };

  const readiness = {
    customerProfiles: { status: "ready" },
    observedChurn: { status: "ready" },
    revenue: { status: "ready" },
    segments: { status: "ready" },
  };

  // =========================================================================
  // 1. PORTFOLIO & COHORT METRIC RECONCILIATION
  // =========================================================================
  describe("1. Portfolio & Cohort Baseline Reconciliation", () => {
    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping,
      readiness,
      groupingDimension: "Contract",
      selectedGroupingCol: "Contract",
    });

    it("verifies exact portfolio totals: 20,000 accounts, 3,326 churned, 16.63% baseline churn", () => {
      expect(canonical.portfolio.total_customers.result).toBe(20000);
      expect(canonical.portfolio.churned_customers.result).toBe(3326);
      expect(canonical.portfolio.baseline_churn_rate.result).toBeCloseTo(16.63, 2);
    });

    it("verifies Month-to-month cohort: 11,960 accounts, 21.30% churn, +4.67 pp gap, 1.281x RR, 76.61% churn share", () => {
      const m2m = canonical.cohorts.find(c => c.cohort_name === "Month-to-month");
      expect(m2m).toBeDefined();
      expect(m2m?.customers).toBe(11960);
      expect(m2m?.observed_churn_count).toBe(2548);
      expect(m2m?.observed_churn_rate_pct).toBeCloseTo(21.30, 2);
      expect(m2m?.churn_rate_delta_pp).toBeCloseTo(4.67, 2);
      expect(m2m?.relative_risk).toBeCloseTo(1.281, 3);
      expect(m2m?.churn_concentration_pct).toBeCloseTo(76.61, 2);
    });

    it("verifies One year cohort: 4,957 accounts, 11.06% churn, -5.57 pp gap, 0.665x RR, 16.48% churn share", () => {
      const oneYear = canonical.cohorts.find(c => c.cohort_name === "One year");
      expect(oneYear).toBeDefined();
      expect(oneYear?.customers).toBe(4957);
      expect(oneYear?.observed_churn_count).toBe(548);
      expect(oneYear?.observed_churn_rate_pct).toBeCloseTo(11.06, 2);
      expect(oneYear?.churn_rate_delta_pp).toBeCloseTo(-5.57, 2);
      expect(oneYear?.relative_risk).toBeCloseTo(0.665, 3);
      expect(oneYear?.churn_concentration_pct).toBeCloseTo(16.48, 2);
    });

    it("verifies Two year cohort: 3,083 accounts, 7.46% churn, -9.17 pp gap, 0.449x RR, 6.92% churn share", () => {
      const twoYear = canonical.cohorts.find(c => c.cohort_name === "Two year");
      expect(twoYear).toBeDefined();
      expect(twoYear?.customers).toBe(3083);
      expect(twoYear?.observed_churn_count).toBe(230);
      expect(twoYear?.observed_churn_rate_pct).toBeCloseTo(7.46, 2);
      expect(twoYear?.churn_rate_delta_pp).toBeCloseTo(-9.17, 2);
      expect(twoYear?.relative_risk).toBeCloseTo(0.449, 3);
      expect(twoYear?.churn_concentration_pct).toBeCloseTo(6.92, 2);
    });
  });

  // =========================================================================
  // 2. FINANCIAL CONTRACT RECONCILIATION
  // =========================================================================
  describe("2. Financial Metric Contracts & Disambiguation", () => {
    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping,
      readiness,
      groupingDimension: "Contract",
      selectedGroupingCol: "Contract",
    });

    it("verifies Monthly Recurring Revenue ($2.20M)", () => {
      expect(canonical.portfolio.monthly_recurring_revenue).toBeDefined();
      expect(canonical.portfolio.monthly_recurring_revenue?.result).toBeCloseTo(2203599.69, 1);
      expect(canonical.portfolio.monthly_recurring_revenue?.display_name).toBe("Monthly Recurring Revenue (MRR)");
    });

    it("verifies Annualized ARR ($26.44M)", () => {
      expect(canonical.portfolio.annualized_recurring_revenue).toBeDefined();
      expect(canonical.portfolio.annualized_recurring_revenue?.result).toBeCloseTo(26443196.28, 1);
      expect(canonical.portfolio.annualized_recurring_revenue?.calculation_definition).toBe("Monthly Recurring Revenue * 12");
    });

    it("verifies Historical Recorded Charges ($71.98M)", () => {
      expect(canonical.portfolio.historical_recorded_charges).toBeDefined();
      expect(canonical.portfolio.historical_recorded_charges?.result).toBeCloseTo(71980506.35, 1);
      expect(canonical.portfolio.historical_recorded_charges?.display_name).toBe("Historical Recorded Charges");
    });

    it("verifies Average MRR / Customer ($110.18 / mo)", () => {
      expect(canonical.portfolio.average_mrr_per_customer).toBeDefined();
      expect(canonical.portfolio.average_mrr_per_customer?.result).toBeCloseTo(110.18, 2);
    });
  });

  // =========================================================================
  // 3. HISTORICAL EXPERIMENT RECONCILIATION
  // =========================================================================
  describe("3. Historical Retention Experiment Reconciliation", () => {
    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping,
      readiness,
      groupingDimension: "Contract",
      selectedGroupingCol: "Contract",
    });

    it("verifies Treatment: 1,629 accounts @ 71.58% 90-day retention", () => {
      const exp = canonical.historical_experiment;
      expect(exp).toBeDefined();
      expect(exp?.treatmentCount).toBe(1629);
      expect(exp?.treatmentRetainedCount).toBe(1166);
      expect(exp?.treatmentRetentionRate).toBeCloseTo(71.58, 2);
    });

    it("verifies Control: 1,650 accounts @ 65.09% 90-day retention", () => {
      const exp = canonical.historical_experiment;
      expect(exp).toBeDefined();
      expect(exp?.controlCount).toBe(1650);
      expect(exp?.controlRetainedCount).toBe(1074);
      expect(exp?.controlRetentionRate).toBeCloseTo(65.09, 2);
    });

    it("verifies observed difference: +6.49 pp strictly labeled as 'Observed treatment-control difference'", () => {
      const exp = canonical.historical_experiment;
      expect(exp).toBeDefined();
      expect(exp?.retentionDifferencePp).toBeCloseTo(6.49, 2);
      expect(exp?.statusLabel).toContain("Observed treatment-control difference");
    });
  });

  // =========================================================================
  // 4. FINDING CONTRACT & EXECUTIVE SECTIONS (DECISION ENGINE)
  // =========================================================================
  describe("4. Finding Contract & 5-Section Executive Finding Cards", () => {
    const canonical = computeCanonicalMetrics({
      customers,
      rows,
      mapping,
      readiness,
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

    it("contains findings with all 24 required fields on FindingContract", () => {
      expect(brief.findings.length).toBeGreaterThan(0);
      const finding = brief.findings[0];
      const contract = finding.contract;
      expect(contract).toBeDefined();

      const required24Fields = [
        "finding_id", "title", "business_statement", "population_definition", "time_window",
        "numerator", "denominator", "metric", "metric_formula", "comparison_population",
        "absolute_difference", "relative_difference", "evidence_type", "statistical_method",
        "p_value", "adjustment_method", "confidence_interval", "business_meaning",
        "what_is_known", "what_is_not_known", "decision_implication", "recommended_next_step",
        "source_columns", "limitations"
      ];

      for (const field of required24Fields) {
        expect(contract).toHaveProperty(field);
      }
      expect(contract.source_columns.length).toBeGreaterThan(0);
      expect(contract.limitations.length).toBeGreaterThan(0);
    });

    it("contains all 5 mandatory executive sections on every finding", () => {
      for (const finding of brief.findings) {
        const sections = finding.executive_sections;
        expect(sections).toBeDefined();
        expect(typeof sections.what_happened).toBe("string");
        expect(sections.what_happened.length).toBeGreaterThan(10);
        expect(typeof sections.why_it_matters).toBe("string");
        expect(sections.why_it_matters.length).toBeGreaterThan(10);
        expect(Array.isArray(sections.what_the_data_supports)).toBe(true);
        expect(sections.what_the_data_supports.length).toBeGreaterThan(0);
        expect(Array.isArray(sections.what_the_data_does_not_establish)).toBe(true);
        expect(sections.what_the_data_does_not_establish.length).toBeGreaterThan(0);
        expect(typeof sections.what_should_happen_next).toBe("string");
        expect(sections.what_should_happen_next.length).toBeGreaterThan(10);
        expect(finding.verification_badge).toBe("ASSOCIATION VERIFIED");
      }
    });

    it("strictly avoids causal language on lower-churn comparison cohorts", () => {
      const lowerChurnFindings = brief.findings.filter(f => (f.observedChurnRate ?? 0) < (canonical.portfolio.baseline_churn_rate.result ?? 0));
      for (const f of lowerChurnFindings) {
        expect(f.headline).toContain("Observed Retention Comparison");
        expect(f.headline).not.toContain("Durable Retention Benchmark");
        expect(f.recommendedAction).not.toContain("replicate durable retention");
      }
    });

    it("displays 'Not established by available data' for unestablished metrics to watch targets", () => {
      for (const m of brief.metricsToWatch) {
        expect(m.targetOrBenchmark).toContain("Not established by available data");
      }
    });
  });

  // =========================================================================
  // 5. 11-STATE ACTION MACHINE & LIVE TEST PRECONDITIONS
  // =========================================================================
  describe("5. 11-State Action Machine & Precondition Validation", () => {
    it("supports all 11 action lifecycle states in state transitions", () => {
      const expectedStates: ActionLifecycleState[] = [
        "DISCOVERED", "EVIDENCE_READY", "DRAFT", "READY_FOR_DESIGN",
        "READY", "SCHEDULED", "RUNNING", "MEASURING", "EVALUATED",
        "COMPLETED", "STOPPED", "BLOCKED"
      ];

      for (const st of expectedStates) {
        expect(VALID_ACTION_TRANSITIONS[st]).toBeDefined();
        expect(Array.isArray(VALID_ACTION_TRANSITIONS[st])).toBe(true);
      }
    });

    it("correctly identifies valid and invalid state transitions", () => {
      expect(canTransitionAction("DRAFT", "READY")).toBe(true);
      expect(canTransitionAction("READY", "RUNNING")).toBe(true);
      expect(canTransitionAction("RUNNING", "MEASURING")).toBe(true);
      expect(canTransitionAction("MEASURING", "EVALUATED")).toBe(true);
      expect(canTransitionAction("DISCOVERED", "COMPLETED")).toBe(false);
    });

    it("validates all 11 live test preconditions and blocks incomplete actions", () => {
      const incompleteAction: ActionEntity = {
        id: "test-act-1",
        datasetId: 18,
        title: "Test Incomplete Action",
        status: "READY",
        findingId: "f-1",
        targetCohort: "Month-to-month",
        eligiblePopulation: 11960,
        actionClassification: "Experimental",
        evidenceSummary: "Elevated churn",
        targetPopulationDefinition: "Month-to-month customers",
        whyThisPopulation: "High churn concentration",
        interventionHypothesis: "Proactive check-in",
        interventionDefinition: "Onboarding phone call",
        primaryKpi: "90-day retention",
        timing: "", // Incomplete!
        owner: "", // Incomplete!
        guardrails: "", // Incomplete!
        successCriteria: "", // Incomplete!
        controlGroupDesign: {
          enabled: true,
          controlSplitPct: 0, // Incomplete! (0%)
          allocationMethod: "none", // Incomplete!
          minimumDetectableEffectPp: 3.0,
          statisticalThreshold: 0.05,
        },
        executionPlan: "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const validation = validateLiveTestPreconditions(incompleteAction);
      expect(validation.isValid).toBe(false);
      expect(validation.blockers.length).toBeGreaterThan(0);
      expect(validation.checkedElements.owner).toBe(false);
      expect(validation.checkedElements.measurementWindow).toBe(false);
      expect(validation.checkedElements.controlHoldout).toBe(false);
      expect(validation.checkedElements.guardrails).toBe(false);
    });

    it("approves fully configured action when all 11 preconditions are verified", () => {
      const completeAction: ActionEntity = {
        id: "test-act-2",
        datasetId: 18,
        title: "Month-to-month Retention Live Test",
        status: "READY",
        findingId: "finding-1-month-to-month",
        targetCohort: "Month-to-month",
        eligiblePopulation: 11960,
        actionClassification: "Experimental",
        evidenceSummary: "Elevated churn observed at 21.30% (+4.67 pp gap).",
        targetPopulationDefinition: "Active customer accounts on Month-to-month contract terms.",
        whyThisPopulation: "Cohort concentrates 76.61% of all company customer churn.",
        interventionHypothesis: "Providing structured 30-day onboarding assistance will improve 90-day retention by ≥3.0 pp.",
        interventionDefinition: "Dedicated customer success outreach at day 14 and day 30 post-signup.",
        primaryKpi: "90-day Customer Retention Rate",
        secondaryKpis: ["CSAT", "Monthly Usage Units"],
        timing: "Launch Day 1; 90-day evaluation window post-intervention.",
        owner: "VP of Customer Success",
        guardrails: "Pause outreach if adverse customer opt-outs exceed 5% of contact volume.",
        successCriteria: "Incremental treatment retention lift of ≥ +3.0 percentage points vs control holdout at p < 0.05.",
        controlGroupDesign: {
          enabled: true,
          controlSplitPct: 20,
          allocationMethod: "randomized_hash",
          minimumDetectableEffectPp: 3.0,
          statisticalThreshold: 0.05,
        },
        executionPlan: "Outreach executed via CRM email and phone queue across 80% treatment group.",
        unitInterventionCost: 15,
        annualCustomerValue: 1320,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const validation = validateLiveTestPreconditions(completeAction);
      expect(validation.isValid).toBe(true);
      expect(validation.blockers.length).toBe(0);
      expect(Object.values(validation.checkedElements).every(Boolean)).toBe(true);
    });
  });
});
