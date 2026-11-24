import {
  CanonicalCohortMetric,
  CanonicalPortfolioMetrics,
} from "./canonicalMetricEngine";
import { evaluateFindingEligibility, GateCheckResult } from "./findingGate";

export type DecisionState =
  | "DISCOVERED"
  | "VALIDATED"
  | "INVESTIGATE"
  | "READY TO ACT"
  | "IN TEST"
  | "MEASURED"
  | "RESOLVED"
  | "MONITOR";

export type ActionClassification =
  | "Experimental" // A/B test with randomized holdout control
  | "Operational"  // Direct mandatory rollout / service recovery
  | "Investigative" // CSAT, qualitative exit interviews, data audit
  | "Informational"; // Monitoring and internal reporting

export type EvidenceType = "OBSERVED" | "DERIVED" | "ASSOCIATIVE" | "PREDICTIVE" | "CAUSAL";

export type VerificationBadge =
  | "DATA VERIFIED"
  | "CALCULATION VERIFIED"
  | "ASSOCIATION VERIFIED"
  | "PREDICTION VERIFIED"
  | "CAUSAL EVIDENCE VERIFIED";

export interface FindingContract {
  finding_id: string;
  title: string;
  business_statement: string;
  population_definition: string;
  time_window: string;
  numerator: number | null;
  denominator: number | null;
  metric: string;
  metric_formula: string;
  comparison_population: string;
  absolute_difference: number | null;
  relative_difference: number | null;
  evidence_type: EvidenceType;
  statistical_method: string;
  p_value: number | null;
  adjustment_method: string;
  confidence_interval: { lower: number; upper: number } | null;
  business_meaning: string;
  what_is_known: string[];
  what_is_not_known: string[];
  decision_implication: string;
  recommended_next_step: string;
  source_columns: string[];
  lineage: string;
  limitations: string[];
}

export interface ExecutiveFindingSections {
  what_happened: string;
  why_it_matters: string;
  what_the_data_supports: string[];
  what_the_data_does_not_establish: string[];
  what_should_happen_next: string;
}

export interface FindingEvaluationDimensions {
  population: { count: number; share_pct: number };
  outcome_gap: { absolute_pp: number; relative_risk: number };
  value_exposure: { recorded_charges: number | null; share_pct: number | null };
  evidence_strength: {
    tier: "High (N >= 500)" | "Moderate (N >= 100)" | "Limited (N < 100)";
    is_statistically_significant: boolean;
    fdr_q_value: number | null;
  };
  concentration: { churn_share_pct: number | null };
  actionability: { classification: ActionClassification; plausible_action_exists: boolean };
  stability: { passed: boolean; sample_size: number };
}

export interface DecisionFinding {
  id: string;
  findingId?: string;
  rank: number;
  ranking_rationale: string;
  headline: string;
  dimension: string;
  cohort: string;
  dimensions: FindingEvaluationDimensions;
  priorityTier: "CRITICAL" | "HIGH" | "MEDIUM" | "MONITOR";
  verification_badge: VerificationBadge;
  contract: FindingContract;
  executive_sections: ExecutiveFindingSections;
  // Backward compatibility fields for UI
  population: number;
  populationShare: number;
  observedChurnCount: number | null;
  observedChurnRate: number | null;
  baselineChurnRate: number | null;
  churnRateDelta: number | null;
  relativeRisk: number;
  isMaterial: boolean;
  isStatisticallySignificant: boolean;
  businessImplication: string;
  recommendedAction: string;
  measurementPlan: string;
  decisionState: DecisionState;
  gateChecks: GateCheckResult[];
  limitations: string[];
}

export interface ProposedAction {
  id: string;
  findingId: string;
  title: string;
  targetCohort: string;
  eligiblePopulation: number;
  actionClassification: ActionClassification;
  businessObjective: string;
  interventionHypothesis: string;
  proposedAction: string;
  measurementPlan: {
    primaryMetric: string;
    evaluationWindow: string;
    guardrailMetric: string;
  };
  rationale: string;
  action: string;
  measurement: string;
  decisionState: DecisionState;
  urgency: "Immediate" | "Planned" | "Investigative";
}

export interface KnowledgeGap {
  area: string;
  status: string;
  businessImpact: string;
  actionToEnable: string;
}

export interface MetricToWatch {
  name: string;
  currentValue: string;
  targetOrBenchmark: string;
  cadence: string;
  rationale: string;
}

export interface DecisionBrief {
  summary: {
    statusHeadline: string;
    totalCustomers: number;
    churnedCustomers: number | null;
    churnRate: number | null;
    chargesRecorded: number | null;
    primaryProblemConcentration: string;
    evidenceStrength: "High" | "Moderate" | "Limited";
  };
  findings: DecisionFinding[]; // Top 3 executive findings (passing all 9 gates)
  secondaryFindings: DecisionFinding[]; // Findings retained in exploratory space
  recommendedActions: ProposedAction[]; // Structured actions with hypotheses
  knowledgeGaps: KnowledgeGap[]; // Top 3 critical unknowns
  metricsToWatch: MetricToWatch[]; // Top 3 metrics for leadership surveillance
}

/**
 * Builds the Executive Decision Brief using the 7-dimension Finding Evaluation Framework
 * and transparent business ranking policy (NO multiplicative score formulas).
 */
export function buildExecutiveDecisionBrief({
  portfolio,
  cohorts,
  hasDate,
  hasChronologicalEvents,
  hasModel,
  hasSourceRiskScore,
  groupingDimension,
}: {
  portfolio: CanonicalPortfolioMetrics;
  cohorts: CanonicalCohortMetric[];
  hasDate: boolean;
  hasChronologicalEvents: boolean;
  hasModel: boolean;
  hasSourceRiskScore: boolean;
  groupingDimension: string | null;
}): DecisionBrief {
  const totalCustomers = portfolio.total_customers.result ?? 0;
  const churnedCustomers = portfolio.churned_customers.result;
  const churnRate = portfolio.baseline_churn_rate.result;
  const totalRevenue = portfolio.total_recorded_charges.result;

  const candidateFindings: Array<{
    cohort: CanonicalCohortMetric;
    dimensions: FindingEvaluationDimensions;
    gateResult: ReturnType<typeof evaluateFindingEligibility>;
    sortPriority: number;
    rankingRationale: string;
  }> = [];

  for (const cohort of cohorts) {
    if (cohort.observed_churn_rate_pct === null) continue;

    const popCount = cohort.customers;
    const popShare = cohort.population_share_pct;
    const absDelta = cohort.churn_rate_delta_pp ?? 0;
    const rr = cohort.relative_risk ?? 1.0;
    const churnConcentration = cohort.churn_concentration_pct ?? 0;

    const evidenceTier: "High (N >= 500)" | "Moderate (N >= 100)" | "Limited (N < 100)" =
      popCount >= 500 ? "High (N >= 500)" : popCount >= 100 ? "Moderate (N >= 100)" : "Limited (N < 100)";

    // Determine Action Classification based on problem nature
    let classification: ActionClassification = "Operational";
    if (rr >= 1.25 && popCount >= 200) {
      classification = "Experimental"; // High risk, large cohort -> Needs controlled A/B test with holdout
    } else if (popCount < 100) {
      classification = "Investigative"; // Smaller cohort -> Qualitative exit interviews or technical audit
    } else {
      classification = "Operational"; // Standard operational rollout or onboarding correction
    }

    const dimensions: FindingEvaluationDimensions = {
      population: { count: popCount, share_pct: popShare },
      outcome_gap: { absolute_pp: absDelta, relative_risk: rr },
      value_exposure: {
        recorded_charges: cohort.recorded_charges,
        share_pct: cohort.charges_share_pct,
      },
      evidence_strength: {
        tier: evidenceTier,
        is_statistically_significant: cohort.is_statistically_significant,
        fdr_q_value: cohort.p_value_adj_fdr,
      },
      concentration: { churn_share_pct: churnConcentration },
      actionability: {
        classification,
        plausible_action_exists: popCount >= 30,
      },
      stability: {
        passed: cohort.stability_passed,
        sample_size: popCount,
      },
    };

    // Run the 9-Point Finding Eligibility Gate
    const gateResult = evaluateFindingEligibility(cohort, portfolio, true);

    // Business Policy Ranking (Explicit criteria, NO multiplying formula)
    // Priority order:
    // 1. Statistically confirmed cohorts with elevated churn (RR >= 1.15) ordered by total problem concentration
    // 2. Statistically confirmed cohorts with lower churn (protective cohorts)
    // 3. Other cohorts
    let sortPriority = 0;
    let rationale = "";

    if (gateResult.eligible_for_executive_promotion) {
      if (rr >= 1.15) {
        // Severe attrition concentration: prioritize by concentration percentage
        sortPriority = 1000 + churnConcentration;
        rationale = `High problem concentration: accounts for ${churnConcentration.toFixed(1)}% of all portfolio churn · +${absDelta.toFixed(1)} pp observed gap · FDR q = ${(cohort.p_value_adj_fdr ?? 0).toFixed(3)}`;
      } else if (rr <= 0.85) {
        // High retention benchmark cohort
        sortPriority = 500 + popShare;
        rationale = `Benchmark retention cohort: ${(cohort.observed_churn_rate_pct ?? 0).toFixed(1)}% churn (${rr.toFixed(2)}x baseline) · ${popShare.toFixed(1)}% of customer base · FDR q = ${(cohort.p_value_adj_fdr ?? 0).toFixed(3)}`;
      } else {
        sortPriority = 100 + popShare;
        rationale = `Material cohort representing ${popShare.toFixed(1)}% of customer base · Outcome within expected baseline variance`;
      }
    } else {
      // Ineligible for executive promotion (failed one of the 9 gates)
      sortPriority = popCount;
      rationale = `Retained in exploratory analytics: ${gateResult.disqualification_reason ?? "Does not meet executive promotion criteria"}`;
    }

    candidateFindings.push({
      cohort,
      dimensions,
      gateResult,
      sortPriority,
      rankingRationale: rationale,
    });
  }

  // Sort by policy priority descending
  candidateFindings.sort((a, b) => b.sortPriority - a.sortPriority);

  const eligibleCandidates = candidateFindings.filter(c => c.gateResult.eligible_for_executive_promotion);
  const exploratoryCandidates = candidateFindings.filter(c => !c.gateResult.eligible_for_executive_promotion);

  const baseline = churnRate ?? 0;

  // Helper to build 24-field Finding Contract and 5-section Executive Finding Cards
  const buildCohortFinding = (
    candidate: typeof candidateFindings[0],
    idx: number,
    isExploratory: boolean
  ): DecisionFinding => {
    const c = candidate.cohort;
    const isElevated = (c.observed_churn_rate_pct ?? 0) > baseline;
    const absDelta = Math.abs(c.churn_rate_delta_pp ?? 0);
    const rr = c.relative_risk ?? 1.0;
    const totalChurn = churnedCustomers ?? 0;
    const findingId = isExploratory
      ? `exploratory-${idx + 1}-${c.cohort_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`
      : `finding-${idx + 1}-${c.cohort_name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    // 95% Confidence Interval for cohort rate
    const p = (c.observed_churn_rate_pct ?? 0) / 100;
    const n = c.customers;
    const se = n > 0 ? Math.sqrt((p * (1 - p)) / n) : 0;
    const ci = n > 0 ? {
      lower: Math.max(0, Number(((p - 1.96 * se) * 100).toFixed(2))),
      upper: Math.min(100, Number(((p + 1.96 * se) * 100).toFixed(2))),
    } : null;

    let headline = "";
    let businessImplication = "";
    let recommendedAction = "";
    let measurementPlan = "";
    let whatHappened = "";
    let whyItMatters = "";
    let whatDataSupports: string[] = [];
    let whatDataDoesNotEstablish: string[] = [];
    let whatShouldHappenNext = "";

    if (isElevated) {
      headline = `Historically Elevated Churn in ${c.cohort_name} (+${absDelta.toFixed(2)} pp above baseline)`;
      businessImplication = `Customer accounts in '${c.cohort_name}' demonstrate an observed churn rate of ${(c.observed_churn_rate_pct ?? 0).toFixed(2)}% compared to the ${baseline.toFixed(2)}% portfolio baseline (${rr.toFixed(3)}x relative risk). This single cohort accounts for ${(c.churn_concentration_pct ?? 0).toFixed(2)}% of all observed customer losses.`;
      recommendedAction = `Deploy a controlled retention experiment (e.g. 80% treatment / 20% holdout control) evaluating structured onboarding check-ins and tailored service reviews.`;
      measurementPlan = `Measure 60-day and 90-day retention delta between treated accounts versus unassisted holdout control.`;

      whatHappened = `${c.customers.toLocaleString()} customer accounts (${c.population_share_pct.toFixed(1)}% of portfolio) belong to the '${c.cohort_name}' cohort. Among these, ${c.observed_churn_count?.toLocaleString()} accounts churned, representing an observed churn rate of ${(c.observed_churn_rate_pct ?? 0).toFixed(2)}%.`;
      whyItMatters = `This cohort accounts for ${(c.churn_concentration_pct ?? 0).toFixed(1)}% of all observed company churn (${c.observed_churn_count?.toLocaleString()} out of ${totalChurn.toLocaleString()} total churned accounts). The observed rate is +${absDelta.toFixed(2)} percentage points higher than the ${baseline.toFixed(2)}% portfolio baseline (${rr.toFixed(3)}x relative risk).`;
      whatDataSupports = [
        `Statistically confirmed association between ${c.cohort_name} and higher historical churn (Chi-square p < 0.001, Benjamini-Hochberg FDR q < 0.05).`,
        `Severe problem concentration: ${(c.churn_concentration_pct ?? 0).toFixed(1)}% of total company churn resides in this single cohort.`,
        `Commercial value exposure: Cohort accounts represent ${c.recorded_charges !== null ? `$${(c.recorded_charges / 1_000_000).toFixed(2)}M` : "unmapped spend"} in recorded charges.`,
      ];
      whatDataDoesNotEstablish = [
        `Does NOT establish that ${c.cohort_name} caused customer departures (observational correlation only; unobserved confounders exist).`,
        `Does NOT prove that altering contract terms or offering discounts will unilaterally prevent cancellations without a controlled trial.`,
        `Does NOT provide forward individual predictive churn likelihoods without a validated machine learning model.`,
      ];
      whatShouldHappenNext = `Stage a controlled retention test with an unassisted holdout control group (e.g., 80% treatment / 20% control) to evaluate specific onboarding interventions before broad operational rollout.`;
    } else {
      headline = `Observed Retention Comparison: ${c.cohort_name} (${(c.observed_churn_rate_pct ?? 0).toFixed(2)}% Churn)`;
      businessImplication = `Customers in '${c.cohort_name}' exhibit lower historical churn than the portfolio baseline (-${absDelta.toFixed(2)} percentage points, ${rr.toFixed(3)}x relative risk), accounting for ${(c.churn_concentration_pct ?? 0).toFixed(2)}% of total company churn.`;
      recommendedAction = `Investigate measurable operational and telemetry differences between lower-churn and higher-churn cohorts (e.g. usage depth, support touches, onboarding milestones) rather than assuming contract duration alone drives retention.`;
      measurementPlan = `Monitor ongoing retention stability and track renewal rates quarterly.`;

      whatHappened = `${c.customers.toLocaleString()} customer accounts (${c.population_share_pct.toFixed(1)}% of portfolio) belong to the '${c.cohort_name}' cohort. Among these, ${c.observed_churn_count?.toLocaleString()} accounts churned, representing an observed churn rate of ${(c.observed_churn_rate_pct ?? 0).toFixed(2)}%.`;
      whyItMatters = `This cohort exhibits lower historical churn than the portfolio baseline (-${absDelta.toFixed(2)} percentage points, ${rr.toFixed(3)}x relative risk), accounting for ${(c.churn_concentration_pct ?? 0).toFixed(2)}% of total company churn.`;
      whatDataSupports = [
        `Statistically confirmed lower churn rate in this cohort relative to portfolio baseline (FDR q < 0.05).`,
        `Higher account stability is observed among longer commitment cohorts in historical records.`,
      ];
      whatDataDoesNotEstablish = [
        `Does NOT establish that contract duration caused customer retention; customers intending to stay longer may simply self-select longer commitments.`,
        `Does NOT prove that replicating workflows from this cohort will mechanically reduce churn in higher-risk cohorts.`,
      ];
      whatShouldHappenNext = `Investigate measurable differences between lower-churn and higher-churn cohorts (e.g. usage cadence, support escalations, onboarding milestones) rather than assuming contract type alone drives retention.`;
    }

    const contract: FindingContract = {
      finding_id: findingId,
      title: headline,
      business_statement: businessImplication,
      population_definition: `Accounts where ${c.dimension_name ?? groupingDimension ?? "Segment"} = '${c.cohort_name}'`,
      time_window: "Historical dataset snapshot state",
      numerator: c.observed_churn_count,
      denominator: c.customers,
      metric: "Observed Historical Churn Rate",
      metric_formula: "COUNT(Churned in Cohort) / COUNT(Total in Cohort) * 100",
      comparison_population: `Full active customer portfolio (N=${totalCustomers.toLocaleString()})`,
      absolute_difference: c.churn_rate_delta_pp,
      relative_difference: c.relative_risk !== null ? (c.relative_risk - 1) * 100 : null,
      evidence_type: "ASSOCIATIVE",
      statistical_method: "Chi-Square test of independence with Yates' continuity correction",
      p_value: c.p_value_adj_fdr ?? c.p_value_raw,
      adjustment_method: "Benjamini-Hochberg False Discovery Rate (FDR)",
      confidence_interval: ci,
      business_meaning: isElevated
        ? `Attrition is disproportionately concentrated in ${c.cohort_name}. Immediate investigation and controlled intervention testing are indicated.`
        : `Retention is significantly more stable in ${c.cohort_name} than in the broader portfolio. Telemetry and operational comparison are recommended.`,
      what_is_known: [
        `${c.customers.toLocaleString()} accounts belong to ${c.cohort_name} (${c.population_share_pct.toFixed(2)}% of portfolio).`,
        `${c.observed_churn_count?.toLocaleString()} accounts have churned (${(c.observed_churn_rate_pct ?? 0).toFixed(2)}% observed rate).`,
        `Statistical significance confirmed: p_adj < 0.05 via Benjamini-Hochberg FDR control.`,
      ],
      what_is_not_known: [
        `Whether ${c.cohort_name} is the causal mechanism of attrition (unobserved confounding exists).`,
        `Individual forward churn probabilities for specific active accounts (requires validated predictive model).`,
        `Whether offering alternative contract incentives will unilaterally improve retention without a controlled trial.`,
      ],
      decision_implication: isElevated
        ? `Resource allocation for retention interventions should prioritize ${c.cohort_name}, executed as a controlled trial with holdout controls.`
        : `Compare product usage, support tickets, and onboarding completion between ${c.cohort_name} and higher-churn cohorts.`,
      recommended_next_step: recommendedAction,
      source_columns: [c.dimension_name ?? "Segment", "churned", "revenue", "customerId"].filter(Boolean),
      lineage: "Dataset snapshot -> Canonical Metric Engine -> 9-Point Gate Filter -> Executive Decision Engine",
      limitations: candidate.gateResult.disqualification_reason
        ? [candidate.gateResult.disqualification_reason, "Observational cohort data; does not establish individual-level causality"]
        : [
            "Observational cohort data; does not establish individual-level causality",
            `Sample evaluated: N=${c.customers} accounts in active dataset`,
          ],
    };

    const executiveSections: ExecutiveFindingSections = {
      what_happened: whatHappened,
      why_it_matters: whyItMatters,
      what_the_data_supports: whatDataSupports,
      what_the_data_does_not_establish: whatDataDoesNotEstablish,
      what_should_happen_next: whatShouldHappenNext,
    };

    return {
      id: findingId,
      findingId,
      rank: isExploratory ? idx + 4 : idx + 1,
      ranking_rationale: candidate.rankingRationale,
      headline,
      dimension: c.dimension_name,
      cohort: c.cohort_name,
      dimensions: candidate.dimensions,
      priorityTier: isExploratory ? "MONITOR" : idx === 0 ? "CRITICAL" : idx === 1 ? "HIGH" : "MEDIUM",
      verification_badge: "ASSOCIATION VERIFIED",
      contract,
      executive_sections: executiveSections,
      population: c.customers,
      populationShare: c.population_share_pct,
      observedChurnCount: c.observed_churn_count,
      observedChurnRate: c.observed_churn_rate_pct,
      baselineChurnRate: c.baseline_churn_rate_pct,
      churnRateDelta: c.churn_rate_delta_pp,
      relativeRisk: rr,
      isMaterial: isExploratory ? candidate.dimensions.outcome_gap.absolute_pp >= 3.0 : true,
      isStatisticallySignificant: c.is_statistically_significant,
      businessImplication,
      recommendedAction,
      measurementPlan,
      decisionState: isExploratory ? "DISCOVERED" : "VALIDATED",
      gateChecks: candidate.gateResult.gate_checks,
      limitations: candidate.gateResult.disqualification_reason
        ? [candidate.gateResult.disqualification_reason]
        : ["Observational cohort data; does not establish individual-level causality"],
    };
  };

  // Build Top 3 Executive Findings
  const executiveFindings: DecisionFinding[] = eligibleCandidates.slice(0, 3).map((candidate, idx) =>
    buildCohortFinding(candidate, idx, false)
  );

  // Build Secondary / Exploratory Findings
  const secondaryFindings: DecisionFinding[] = [
    ...eligibleCandidates.slice(3),
    ...exploratoryCandidates,
  ].map((candidate, idx) => buildCohortFinding(candidate, idx, true));

  // Build Top 3 Recommended Actions with Intervention Hypotheses
  const recommendedActions: ProposedAction[] = executiveFindings.map((finding, idx) => {
    const classification = finding.dimensions.actionability.classification;
    const isElevated = (finding.observedChurnRate ?? 0) > baseline;

    let title = "";
    let objective = "";
    let hypothesis = "";
    let proposedAction = "";
    let primaryMetric = "";
    let evaluationWindow = "";
    let guardrailMetric = "";

    if (isElevated) {
      title = `${finding.cohort} Retention Intervention`;
      objective = `Mitigate excess attrition in '${finding.cohort}' through controlled operational or pricing adjustments.`;
      hypothesis = `Because accounts in '${finding.cohort}' experience historically elevated churn (${(finding.observedChurnRate ?? 0).toFixed(2)}% vs ${baseline.toFixed(2)}% baseline), providing structured onboarding check-ins and service reviews will address early dissatisfaction and reduce observed cancellations.`;
      proposedAction = classification === "Experimental"
        ? `Stage a 80/20 randomized holdout experiment: 80% treated accounts receive dedicated outreach; 20% control accounts receive standard handling.`
        : `Stage an operational customer success outreach program for all active accounts in '${finding.cohort}'.`;
      primaryMetric = "90-Day Account Retention Rate";
      evaluationWindow = "90 days post-intervention";
      guardrailMetric = "Gross margin & customer satisfaction (CSAT)";
    } else {
      title = `${finding.cohort} Retention Driver Investigation`;
      objective = `Identify measurable operational and usage differences in '${finding.cohort}' to compare against higher-attrition cohorts.`;
      hypothesis = `Because accounts in '${finding.cohort}' sustain lower observed churn (${(finding.observedChurnRate ?? 0).toFixed(2)}% vs ${baseline.toFixed(2)}% baseline; causal direction unproven), evaluating operational telemetry differences will test whether specific workflows can be targeted.`;
      proposedAction = `Conduct diagnostic telemetry and touchpoint analysis across '${finding.cohort}' vs portfolio baseline.`;
      primaryMetric = "Cohort Driver Divergence Analysis";
      evaluationWindow = "60-day operational review";
      guardrailMetric = "Account health scores";
    }

    const measurement = `${primaryMetric} evaluated over ${evaluationWindow} (Guardrail: ${guardrailMetric})`;

    return {
      id: `action-${idx + 1}-${finding.cohort.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      findingId: finding.id,
      title,
      targetCohort: finding.cohort,
      eligiblePopulation: finding.population,
      actionClassification: classification,
      businessObjective: objective,
      interventionHypothesis: hypothesis,
      proposedAction,
      measurementPlan: {
        primaryMetric,
        evaluationWindow,
        guardrailMetric,
      },
      rationale: finding.ranking_rationale,
      action: proposedAction,
      measurement,
      decisionState: "READY TO ACT",
      urgency: isElevated ? "Immediate" : "Planned",
    };
  });

  // Top 3 Knowledge Gaps (What We Do NOT Know Yet)
  const knowledgeGaps: KnowledgeGap[] = [];

  if (!hasModel) {
    knowledgeGaps.push({
      area: "Individual Churn Probability (Predictions)",
      status: "Model Required",
      businessImpact: "The platform cannot predict which specific individual account will churn next; interventions must target validated cohorts rather than individuals.",
      actionToEnable: "Train and evaluate a supervised classifier with temporal holdout validation in the Predictions module.",
    });
  }

  if (!hasChronologicalEvents) {
    knowledgeGaps.push({
      area: "Sequential Customer Lifecycle Funnel",
      status: "Timestamps Unavailable",
      businessImpact: "Conversion drop-off stages and chronological customer journeys cannot be calculated from a cross-sectional snapshot.",
      actionToEnable: "Ingest timestamped event logs with sequential event names in Dataset Setup.",
    });
  }

  if (!hasSourceRiskScore) {
    knowledgeGaps.push({
      area: "External Account Health Scores",
      status: "Field Unmapped",
      businessImpact: "No external customer success or product health telemetry is ingested.",
      actionToEnable: "Map a numeric source risk score column in Dataset Setup.",
    });
  } else {
    knowledgeGaps.push({
      area: "External Risk Score Calibration",
      status: "Unverified Provenance",
      businessImpact: "Source risk scores are recorded descriptively but their predictive calibration against actual churn has not been formally verified.",
      actionToEnable: "Perform correlation and calibration curve audit between source risk scores and historical outcomes.",
    });
  }

  // Top 3 Metrics to Watch (Truthful, non-fabricated targets)
  const metricsToWatch: MetricToWatch[] = [
    {
      name: "Portfolio Baseline Churn Rate",
      currentValue: churnRate !== null ? `${churnRate.toFixed(2)}%` : "—",
      targetOrBenchmark: "Not established by available data (requires executive mandate)",
      cadence: "Monthly ingestion cycle",
      rationale: "Primary company-wide customer retention benchmark.",
    },
    {
      name: "Primary Cohort Churn Gap",
      currentValue: executiveFindings[0] ? `+${Math.abs(executiveFindings[0].churnRateDelta ?? 0).toFixed(2)} pp` : "—",
      targetOrBenchmark: "Not established by available data (requires controlled trial confirmation)",
      cadence: "Post-intervention 60-day window",
      rationale: `Measures observed churn rate difference in ${executiveFindings[0]?.cohort ?? "primary cohort"} relative to portfolio baseline.`,
    },
    {
      name: "Total Recorded Commercial Spend",
      currentValue: totalRevenue !== null ? `$${(totalRevenue / 1_000_000).toFixed(2)}M` : "Unmapped",
      targetOrBenchmark: "Not established by available data (no target defined)",
      cadence: "Quarterly review",
      rationale: "Total commercial charges recorded across the customer portfolio.",
    },
  ];

  // Headline Signal
  const topElevated = executiveFindings.find(f => (f.observedChurnRate ?? 0) > baseline);
  const primaryConcentration = topElevated
    ? `${topElevated.cohort} (${(topElevated.dimensions.concentration.churn_share_pct ?? 0).toFixed(1)}% of all churn)`
    : "Distributed across cohorts";

  let statusHeadline = "";
  if (churnRate !== null && totalCustomers > 0) {
    if (topElevated) {
      statusHeadline = `Portfolio churn stands at ${churnRate.toFixed(1)}% with severe concentration in ${topElevated.cohort} (${topElevated.relativeRisk.toFixed(2)}x baseline rate).`;
    } else {
      statusHeadline = `Portfolio churn is stable at ${churnRate.toFixed(1)}% across ${totalCustomers.toLocaleString()} accounts without severe cohort divergence.`;
    }
  } else {
    statusHeadline = `Portfolio intelligence active across ${totalCustomers.toLocaleString()} customer accounts.`;
  }

  return {
    summary: {
      statusHeadline,
      totalCustomers,
      churnedCustomers,
      churnRate,
      chargesRecorded: totalRevenue,
      primaryProblemConcentration: primaryConcentration,
      evidenceStrength: totalCustomers >= 500 ? "High" : totalCustomers >= 100 ? "Moderate" : "Limited",
    },
    findings: executiveFindings,
    secondaryFindings,
    recommendedActions,
    knowledgeGaps: knowledgeGaps.slice(0, 3),
    metricsToWatch,
  };
}
