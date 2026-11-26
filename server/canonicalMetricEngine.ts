import {
  MetricEvidenceType,
  MetricAvailability,
  MetricUnit,
  benjaminiHochberg,
  calculate2x2PValue,
} from "./evidenceEngine";

export type MetricAggregationType = "ratio" | "count" | "mean" | "sum" | "distribution";
export type MetricValidity = "VALID" | "SUSPECT_SMALL_N" | "INVALID_FIELDS" | "NOT_COMPUTABLE";

export interface CanonicalMetricContract<T = number | null> {
  metric_id: string;
  display_name: string;
  definition: string;
  calculation_definition: string;
  entity_grain: string;
  source_fields: string[];
  population_definition: string;
  filters: string[];
  denominator: number | null;
  numerator: number | null;
  time_semantics: string;
  aggregation: MetricAggregationType;
  baseline_definition: string | null;
  result: T;
  value: T;
  formatted_result: string;
  sample_size: number;
  validity: MetricValidity;
  limitations: string[];
  evidence_type: MetricEvidenceType;
  availability: MetricAvailability;
  unit: MetricUnit;
}

export interface CanonicalCohortMetric {
  cohort_name: string;
  dimension_name: string;
  customers: number;
  population_share_pct: number;
  observed_churn_count: number | null;
  observed_churn_rate_pct: number | null;
  baseline_churn_rate_pct: number | null;
  churn_rate_delta_pp: number | null; // Absolute percentage point delta: (cohort_rate - baseline_rate)
  relative_risk: number | null; // CohortRate / BaselineRate
  odds_ratio: number | null;
  churn_concentration_pct: number | null; // % of total company churn residing in this cohort
  recorded_charges: number | null;
  average_charges: number | null;
  charges_share_pct: number | null;
  p_value_raw: number | null;
  p_value_adj_fdr: number | null;
  is_statistically_significant: boolean;
  sample_size: number;
  stability_passed: boolean;
  association_summary: string;
}

export interface CanonicalPortfolioMetrics {
  total_customers: CanonicalMetricContract<number>;
  churned_customers: CanonicalMetricContract<number | null>;
  baseline_churn_rate: CanonicalMetricContract<number | null>;
  total_recorded_charges: CanonicalMetricContract<number | null>;
  average_customer_charges: CanonicalMetricContract<number | null>;
  monthly_recurring_revenue?: CanonicalMetricContract<number | null>;
  annualized_recurring_revenue?: CanonicalMetricContract<number | null>;
  historical_recorded_charges?: CanonicalMetricContract<number | null>;
  average_mrr_per_customer?: CanonicalMetricContract<number | null>;
  source_risk_score_records: CanonicalMetricContract<number | null>;
  predicted_churn_rate: CanonicalMetricContract<null>;
  revenue_at_risk: CanonicalMetricContract<null>;
}

export interface HistoricalExperimentResult {
  treatmentCount: number;
  treatmentRetainedCount: number;
  treatmentRetentionRate: number;
  controlCount: number;
  controlRetainedCount: number;
  controlRetentionRate: number;
  retentionDifferencePp: number;
  isAvailable: boolean;
  statusLabel: string;
}

export interface CanonicalAnalysisResult {
  portfolio: CanonicalPortfolioMetrics;
  cohorts: CanonicalCohortMetric[];
  grouping_dimension: string | null;
  active_customer_count: number | null;
  new_customer_count: number | null;
  historical_experiment?: HistoricalExperimentResult | null;
  all_metric_contracts: Record<string, CanonicalMetricContract<any>>;
}

/**
 * Helper to format numbers cleanly
 */
function formatNumber(val: number | null | undefined, unit: MetricUnit): string {
  if (val === null || val === undefined) return "—";
  if (unit === "percentage") return `${val.toFixed(2)}%`;
  if (unit === "native_currency") {
    if (Math.abs(val) >= 1_000_000) {
      return `$${(val / 1_000_000).toFixed(2)}M`;
    }
    if (Math.abs(val) >= 1_000) {
      return `$${(val / 1_000).toFixed(2)}K`;
    }
    return `$${val.toFixed(2)}`;
  }
  if (unit === "count") return val.toLocaleString("en-US");
  if (unit === "ratio") return `${val.toFixed(3)}x`;
  return String(val);
}

/**
 * Computes canonical metrics with formal audit contracts and guaranteed numerical consistency.
 */
export function computeCanonicalMetrics({
  customers,
  rows,
  mapping,
  readiness,
  groupingDimension,
  selectedGroupingCol,
}: {
  customers: Array<{
    externalId: string;
    revenue: number | string | null;
    churned: string | boolean | null;
    riskScore: number | string | null;
    firstObservedAt?: Date | null;
    lastObservedAt?: Date | null;
    segment?: string | null;
  }>;
  rows: Record<string, unknown>[];
  mapping: Record<string, string | undefined>;
  readiness: Record<string, { status: string; reason?: string }>;
  groupingDimension: string | null;
  selectedGroupingCol: string | null;
}): CanonicalAnalysisResult {
  const totalCustomers = customers.length;
  const hasCustomerId = Boolean(mapping.customerId);

  // Financial Semantics & Metrics
  // 1. Monthly Recurring Revenue (MRR) — strictly computed only from recurring monthly billing fields
  const mrrCol = mapping.monthlyCharges ?? (
    mapping.revenue && /\b(mrr|monthly|recurring)\b/i.test(mapping.revenue) ? mapping.revenue : undefined
  );
  const hasMrr = Boolean(mrrCol) && (readiness?.revenue?.status === "ready" || customers.some(c => (c as any).monthlyCharges !== undefined));
  let mrrVal: number | null = null;
  if (mrrCol && rows && rows.length > 0) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < rows.length; i++) {
      const val = rows[i][mrrCol];
      if (val !== undefined && val !== null) {
        const n = parseFloat(String(val).replace(/[₹,$\s]/g, ""));
        if (Number.isFinite(n)) {
          sum += n;
          count++;
        }
      }
    }
    if (count > 0) mrrVal = sum;
  }
  if (mrrVal === null && totalCustomers > 0 && hasMrr) {
    mrrVal = customers.reduce((sum, c) => {
      const n = Number((c as any).monthlyCharges ?? 0);
      return sum + (Number.isFinite(n) ? n : 0);
    }, 0);
  }

  // 2. Annualized Recurring Revenue (ARR = MRR * 12)
  const arrVal = mrrVal !== null ? mrrVal * 12 : null;

  // 3. Average MRR per Customer
  const avgMrrVal = (mrrVal !== null && totalCustomers > 0) ? mrrVal / totalCustomers : null;

  const totalChargesCol = mapping.totalCharges ?? (mapping.revenue && mapping.revenue !== mrrCol ? mapping.revenue : undefined);
  let totalChargesVal: number | null = null;
  const isRevenueAvailable = readiness?.revenue?.status !== "unavailable" && (
    readiness?.revenue?.status === "ready" ||
    Boolean(totalChargesCol) ||
    Boolean(mrrCol) ||
    customers.some(c => (c.revenue !== null && c.revenue !== undefined) || (c as any).monthlyCharges !== undefined)
  );

  if (isRevenueAvailable && totalChargesCol && rows && rows.length > 0) {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < rows.length; i++) {
      const val = rows[i][totalChargesCol];
      if (val !== undefined && val !== null) {
        const n = parseFloat(String(val).replace(/[₹,$\s]/g, ""));
        if (Number.isFinite(n)) {
          sum += n;
          count++;
        }
      }
    }
    if (count > 0) totalChargesVal = sum;
  }
  if (isRevenueAvailable && totalChargesVal === null && totalCustomers > 0) {
    const hasAnyRev = customers.some(c => (c.revenue !== null && c.revenue !== undefined) || (c as any).monthlyCharges !== undefined);
    if (hasAnyRev) {
      totalChargesVal = customers.reduce((sum, c) => {
        const n = Number(c.revenue ?? (c as any).monthlyCharges ?? 0);
        return sum + (Number.isFinite(n) ? n : 0);
      }, 0);
    }
  }
  // Fallback to mrrVal if total charges column unmapped and revenue available
  if (isRevenueAvailable && totalChargesVal === null) {
    totalChargesVal = mrrVal;
  }
  if (!isRevenueAvailable) {
    mrrVal = null;
    totalChargesVal = null;
  }

  const avgChargesVal = (totalChargesVal !== null && totalCustomers > 0)
    ? totalChargesVal / totalCustomers
    : null;

  const hasRevenue = Boolean(hasMrr || (totalChargesCol && totalChargesVal !== null) || totalChargesVal !== null);

  // Observed Churn (Historical)
  const hasObservedChurn = Boolean(mapping.churned) && (readiness?.observedChurn?.status === "ready" || customers.some(c => c.churned !== null));
  let churnedCountVal: number | null = null;
  let churnRateVal: number | null = null;

  if (hasObservedChurn && totalCustomers > 0) {
    churnedCountVal = customers.filter(c => {
      const val = String(c.churned ?? "").trim().toLowerCase();
      return val === "true" || val === "1" || val === "yes";
    }).length;
    churnRateVal = (churnedCountVal / totalCustomers) * 100;
  }

  // Source Risk Score
  const hasSourceRiskScore = Boolean(mapping.riskScore && customers.some(c => c.riskScore !== null));
  const validSourceScores = hasSourceRiskScore
    ? customers.map(c => (c.riskScore !== null && Number.isFinite(Number(c.riskScore))) ? Number(c.riskScore) : null).filter((s): s is number => s !== null)
    : [];
  const score70PlusVal = hasSourceRiskScore && validSourceScores.length > 0
    ? validSourceScores.filter(s => s >= 70).length
    : null;

  // Temporal Activity (Strict: only if valid date column exists)
  const hasDate = Boolean(mapping.date);
  const observedDates = customers.map(c => c.lastObservedAt).filter((d): d is Date => Boolean(d));
  const maxDate = observedDates.length ? new Date(Math.max(...observedDates.map(d => d.getTime()))) : null;
  const activityBoundary = maxDate ? new Date(maxDate.getTime() - 30 * 24 * 60 * 60 * 1000) : null;

  const activeCustomerCount = (hasDate && activityBoundary)
    ? customers.filter(c => c.lastObservedAt && c.lastObservedAt >= activityBoundary).length
    : null;
  const newCustomerCount = (hasDate && activityBoundary)
    ? customers.filter(c => c.firstObservedAt && c.firstObservedAt >= activityBoundary).length
    : null;

  // Historical Experiment Evaluation (Holdout vs Treatment)
  let historicalExperiment: HistoricalExperimentResult | null = null;
  if (rows && rows.length > 0) {
    let trCount = 0;
    let trRet = 0;
    let ctrlCount = 0;
    let ctrlRet = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const group = String(r.Experiment_Group ?? r.experiment_group ?? r.Historical_Experiment_Group ?? r.historical_experiment_group ?? "").trim();
      const rawRet = r.Post_90d_Retained ?? r.post_90d_retained ?? r.Historical_Post_90d_Retained ?? r.historical_post_90d_retained;
      
      const isRetained = rawRet !== undefined && rawRet !== null && (
        parseFloat(String(rawRet)) === 1 ||
        String(rawRet).trim().startsWith("1") ||
        String(rawRet).trim().toLowerCase() === "true" ||
        String(rawRet).trim().toLowerCase() === "yes"
      );

      if (/^treatment$/i.test(group)) {
        trCount++;
        if (isRetained) trRet++;
      } else if (/^control$/i.test(group)) {
        ctrlCount++;
        if (isRetained) ctrlRet++;
      }
    }

    if (trCount > 0 && ctrlCount > 0) {
      const trRate = (trRet / trCount) * 100;
      const ctrlRate = (ctrlRet / ctrlCount) * 100;
      const diffPp = trRate - ctrlRate;
      historicalExperiment = {
        treatmentCount: trCount,
        treatmentRetainedCount: trRet,
        treatmentRetentionRate: trRate,
        controlCount: ctrlCount,
        controlRetainedCount: ctrlRet,
        controlRetentionRate: ctrlRate,
        retentionDifferencePp: diffPp,
        isAvailable: true,
        statusLabel: "Observed treatment-control difference (Observational; verify randomization protocol)",
      };
    }
  }

  // Portfolio Canonical Contracts
  const totalCustomersContract: CanonicalMetricContract<number> = {
    metric_id: "metric_portfolio_total_customers",
    display_name: "Customer Account Entities",
    definition: "Total count of distinct confirmed customer identities in the active dataset.",
    calculation_definition: "COUNT DISTINCT(Customer ID)",
    entity_grain: "Customer Account",
    source_fields: [mapping.customerId].filter(Boolean) as string[],
    population_definition: "All records confirmed with a valid Customer ID",
    filters: ["Customer ID is not null/empty"],
    denominator: null,
    numerator: totalCustomers,
    time_semantics: "Dataset snapshot state",
    aggregation: "count",
    baseline_definition: null,
    result: totalCustomers,
    value: totalCustomers,
    formatted_result: formatNumber(totalCustomers, "count"),
    sample_size: totalCustomers,
    validity: hasCustomerId && totalCustomers > 0 ? "VALID" : "INVALID_FIELDS",
    limitations: ["Cross-system duplicate accounts without shared ID cannot be resolved without entity matching"],
    evidence_type: "SOURCE",
    availability: hasCustomerId ? "AVAILABLE" : "UNAVAILABLE",
    unit: "count",
  };

  const churnedCustomersContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_churned_customers",
    display_name: "Confirmed Historical Churned Accounts",
    definition: "Count of customer accounts with confirmed historical attrition status in source records.",
    calculation_definition: "COUNT DISTINCT(Customer ID where churned == true)",
    entity_grain: "Customer Account",
    source_fields: [mapping.customerId, mapping.churned].filter(Boolean) as string[],
    population_definition: "Confirmed customer accounts",
    filters: ["churned in ('true', '1', 'yes')"],
    denominator: totalCustomers,
    numerator: churnedCountVal,
    time_semantics: "Historical outcome recorded at dataset ingestion",
    aggregation: "count",
    baseline_definition: null,
    result: churnedCountVal,
    value: churnedCountVal,
    formatted_result: formatNumber(churnedCountVal, "count"),
    sample_size: totalCustomers,
    validity: hasObservedChurn ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["Reflects past closed events; does not record churn reason or churn date when timestamps are absent"],
    evidence_type: "DERIVED",
    availability: hasObservedChurn ? "AVAILABLE" : "UNAVAILABLE",
    unit: "count",
  };

  const baselineChurnRateContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_baseline_churn_rate",
    display_name: "Portfolio Baseline Churn Rate",
    definition: "Observed proportion of accounts with historical churn across the entire active portfolio.",
    calculation_definition: "COUNT(Churned) / COUNT(Total) * 100",
    entity_grain: "Customer Account",
    source_fields: [mapping.customerId, mapping.churned].filter(Boolean) as string[],
    population_definition: "Entire confirmed customer base",
    filters: ["Total customer base with confirmed churn status"],
    denominator: totalCustomers,
    numerator: churnedCountVal,
    time_semantics: "Historical snapshot baseline",
    aggregation: "ratio",
    baseline_definition: "Reference baseline for all cohort relative risk evaluations",
    result: churnRateVal,
    value: churnRateVal,
    formatted_result: formatNumber(churnRateVal, "percentage"),
    sample_size: totalCustomers,
    validity: hasObservedChurn && totalCustomers >= 30 ? "VALID" : totalCustomers < 30 ? "SUSPECT_SMALL_N" : "NOT_COMPUTABLE",
    limitations: ["Descriptive baseline only; observational rate without causal adjustment"],
    evidence_type: "DERIVED",
    availability: hasObservedChurn ? "AVAILABLE" : "UNAVAILABLE",
    unit: "percentage",
  };

  const mrrContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_mrr",
    display_name: "Monthly Recurring Revenue (MRR)",
    definition: `Aggregate monthly recurring revenue from confirmed source records.`,
    calculation_definition: `SUM(${mrrCol ?? "revenue"}) across customer accounts`,
    entity_grain: "Financial Value",
    source_fields: [mrrCol].filter(Boolean) as string[],
    population_definition: "All confirmed accounts with recorded recurring revenue",
    filters: ["Revenue value is finite and numeric"],
    denominator: null,
    numerator: mrrVal,
    time_semantics: "Monthly snapshot run-rate",
    aggregation: "sum",
    baseline_definition: null,
    result: mrrVal,
    value: mrrVal,
    formatted_result: formatNumber(mrrVal, "native_currency"),
    sample_size: totalCustomers,
    validity: mrrVal !== null ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["Reflects contracted monthly recurring rate; excludes one-time services"],
    evidence_type: "DERIVED",
    availability: mrrVal !== null ? "AVAILABLE" : "UNAVAILABLE",
    unit: "native_currency",
  };

  const arrContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_arr",
    display_name: "Annualized Recurring Revenue",
    definition: "Annualized run-rate of confirmed monthly recurring revenue (MRR * 12).",
    calculation_definition: "Monthly Recurring Revenue * 12",
    entity_grain: "Financial Value",
    source_fields: [mrrCol].filter(Boolean) as string[],
    population_definition: "All confirmed accounts annualized",
    filters: ["MRR multiplied by 12-month period"],
    denominator: null,
    numerator: arrVal,
    time_semantics: "Annualized run rate",
    aggregation: "sum",
    baseline_definition: null,
    result: arrVal,
    value: arrVal,
    formatted_result: formatNumber(arrVal, "native_currency"),
    sample_size: totalCustomers,
    validity: arrVal !== null ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["Run-rate projection assuming constant account volume without forward attrition modeling"],
    evidence_type: "DERIVED",
    availability: arrVal !== null ? "AVAILABLE" : "UNAVAILABLE",
    unit: "native_currency",
  };

  const avgMrrContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_avg_mrr",
    display_name: "Average MRR / Customer",
    definition: "Mean monthly recurring revenue generated per confirmed customer account.",
    calculation_definition: `SUM(${mrrCol ?? "revenue"}) / COUNT(Customer ID)`,
    entity_grain: "Financial Value",
    source_fields: [mrrCol, mapping.customerId].filter(Boolean) as string[],
    population_definition: "All confirmed accounts",
    filters: ["Total MRR divided by total customer count"],
    denominator: totalCustomers,
    numerator: mrrVal,
    time_semantics: "Average at snapshot",
    aggregation: "mean",
    baseline_definition: null,
    result: avgMrrVal,
    value: avgMrrVal,
    formatted_result: formatNumber(avgMrrVal, "native_currency"),
    sample_size: totalCustomers,
    validity: avgMrrVal !== null ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["Mean can be skewed by high-tier enterprise accounts; evaluate median if distributed"],
    evidence_type: "DERIVED",
    availability: avgMrrVal !== null ? "AVAILABLE" : "UNAVAILABLE",
    unit: "native_currency",
  };

  const totalChargesContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_total_charges",
    display_name: "Recorded Total Charges",
    definition: `Aggregate sum of cumulative recorded charges from source column: ${totalChargesCol ?? mrrCol ?? "unmapped"}.`,
    calculation_definition: `SUM(${totalChargesCol ?? mrrCol ?? "charges"}) across customer accounts`,
    entity_grain: "Financial Value",
    source_fields: [totalChargesCol ?? mrrCol].filter(Boolean) as string[],
    population_definition: "All accounts with recorded numeric charges",
    filters: ["Charges value is finite and numeric"],
    denominator: null,
    numerator: totalChargesVal,
    time_semantics: totalChargesCol ? "Cumulative historical spend" : "Periodic recurring charges",
    aggregation: "sum",
    baseline_definition: null,
    result: totalChargesVal,
    value: totalChargesVal,
    formatted_result: formatNumber(totalChargesVal, "native_currency"),
    sample_size: totalCustomers,
    validity: totalChargesVal !== null ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["Represents cumulative historical spend; does not represent modeled forward Lifetime Value (LTV)"],
    evidence_type: "DERIVED",
    availability: totalChargesVal !== null ? "AVAILABLE" : "UNAVAILABLE",
    unit: "native_currency",
  };

  const avgChargesContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_average_charges",
    display_name: "Average Charges per Account",
    definition: "Mean cumulative recorded charges per confirmed customer entity.",
    calculation_definition: `SUM(${totalChargesCol ?? mrrCol ?? "charges"}) / COUNT(Customer ID)`,
    entity_grain: "Financial Value",
    source_fields: [totalChargesCol ?? mrrCol, mapping.customerId].filter(Boolean) as string[],
    population_definition: "All confirmed accounts",
    filters: ["Total charges divided by total customer count"],
    denominator: totalCustomers,
    numerator: totalChargesVal,
    time_semantics: "Average cumulative spend at snapshot",
    aggregation: "mean",
    baseline_definition: null,
    result: avgChargesVal,
    value: avgChargesVal,
    formatted_result: formatNumber(avgChargesVal, "native_currency"),
    sample_size: totalCustomers,
    validity: avgChargesVal !== null ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["Subject to skew from long-tenure enterprise accounts; check distribution"],
    evidence_type: "DERIVED",
    availability: avgChargesVal !== null ? "AVAILABLE" : "UNAVAILABLE",
    unit: "native_currency",
  };

  const sourceRiskScoreContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_source_risk_score_records",
    display_name: "Source Risk Score >= 70 (Unverified)",
    definition: "Count of accounts where raw external source risk score is 70 or higher.",
    calculation_definition: "COUNT(Customer ID where riskScore >= 70)",
    entity_grain: "Customer Account",
    source_fields: [mapping.riskScore].filter(Boolean) as string[],
    population_definition: "Accounts with numeric source score",
    filters: ["riskScore >= 70"],
    denominator: validSourceScores.length,
    numerator: score70PlusVal,
    time_semantics: "External score at ingestion",
    aggregation: "count",
    baseline_definition: null,
    result: score70PlusVal,
    value: score70PlusVal,
    formatted_result: formatNumber(score70PlusVal, "count"),
    sample_size: validSourceScores.length,
    validity: hasSourceRiskScore ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["External score scale, direction, and predictive validity unverified; NOT a calibrated probability"],
    evidence_type: "SOURCE",
    availability: hasSourceRiskScore ? "AVAILABLE" : "UNAVAILABLE",
    unit: "unverified_score",
  };

  const activeCustomersContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_active_customers",
    display_name: "Active Customers (Recent 30 Days)",
    definition: "Distinct customer entities with activity observed in the 30-day temporal window.",
    calculation_definition: "COUNT DISTINCT(Customer ID with last observed date >= max date - 30 days)",
    entity_grain: "Customer Account",
    source_fields: [mapping.customerId, mapping.date].filter(Boolean) as string[],
    population_definition: "Customer entities observed in the 30-day temporal window",
    filters: ["Last observed date >= dataset max date - 30 days"],
    denominator: totalCustomers,
    numerator: activeCustomerCount,
    time_semantics: "Rolling 30 days prior to dataset maximum timestamp",
    aggregation: "count",
    baseline_definition: null,
    result: activeCustomerCount,
    value: activeCustomerCount,
    formatted_result: formatNumber(activeCustomerCount, "count"),
    sample_size: totalCustomers,
    validity: (hasDate && activityBoundary) ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["Requires timestamped transaction/activity log; unavailable on static snapshots"],
    evidence_type: "DERIVED",
    availability: (hasDate && activityBoundary) ? "AVAILABLE" : "NOT_COMPUTABLE",
    unit: "count",
  };

  const newCustomersContract: CanonicalMetricContract<number | null> = {
    metric_id: "metric_portfolio_new_customers",
    display_name: "New Customers (Recent 30 Days)",
    definition: "Customer entities first acquired in the 30-day temporal window.",
    calculation_definition: "COUNT DISTINCT(Customer ID with first observed date >= max date - 30 days)",
    entity_grain: "Customer Account",
    source_fields: [mapping.customerId, mapping.date].filter(Boolean) as string[],
    population_definition: "Customer entities first acquired in recent window",
    filters: ["First observed date >= dataset max date - 30 days"],
    denominator: totalCustomers,
    numerator: newCustomerCount,
    time_semantics: "Rolling 30 days prior to dataset maximum timestamp",
    aggregation: "count",
    baseline_definition: null,
    result: newCustomerCount,
    value: newCustomerCount,
    formatted_result: formatNumber(newCustomerCount, "count"),
    sample_size: totalCustomers,
    validity: (hasDate && activityBoundary) ? "VALID" : "NOT_COMPUTABLE",
    limitations: ["Requires timestamped history; unavailable on static snapshots"],
    evidence_type: "DERIVED",
    availability: (hasDate && activityBoundary) ? "AVAILABLE" : "NOT_COMPUTABLE",
    unit: "count",
  };

  const predictedChurnRateContract: CanonicalMetricContract<null> = {
    metric_id: "metric_predicted_churn_rate",
    display_name: "Forward Predicted Churn Probability",
    definition: "Model-calibrated likelihood of forward customer attrition.",
    calculation_definition: "Supervised classifier calibrated probability on temporal holdout",
    entity_grain: "Customer Account",
    source_fields: [],
    population_definition: "Requires evaluated machine learning model",
    filters: ["Trained model holdout evaluation"],
    denominator: null,
    numerator: null,
    time_semantics: "Future projection window",
    aggregation: "ratio",
    baseline_definition: null,
    result: null,
    value: null,
    formatted_result: "Model Required",
    sample_size: 0,
    validity: "NOT_COMPUTABLE",
    limitations: ["Predictive churn scoring requires an evaluated, calibrated model on temporal holdouts"],
    evidence_type: "PREDICTION",
    availability: "MODEL_REQUIRED",
    unit: "percentage",
  };

  const revenueAtRiskContract: CanonicalMetricContract<null> = {
    metric_id: "metric_revenue_at_risk",
    display_name: "Revenue at Risk",
    definition: "Expected forward revenue loss based on calibrated individual probabilities.",
    calculation_definition: "SUM(Revenue * Individual Predicted Churn Probability)",
    entity_grain: "Financial Value",
    source_fields: [],
    population_definition: "Requires active predictive model with calibrated probabilities",
    filters: ["Sum of individual expected losses"],
    denominator: null,
    numerator: null,
    time_semantics: "Forward window",
    aggregation: "sum",
    baseline_definition: null,
    result: null,
    value: null,
    formatted_result: "Model Required",
    sample_size: 0,
    validity: "NOT_COMPUTABLE",
    limitations: ["Cannot be computed without a validated predictive model or business policy"],
    evidence_type: "PREDICTION",
    availability: "MODEL_REQUIRED",
    unit: "native_currency",
  };

  const portfolio: CanonicalPortfolioMetrics = {
    total_customers: totalCustomersContract,
    churned_customers: churnedCustomersContract,
    baseline_churn_rate: baselineChurnRateContract,
    total_recorded_charges: totalChargesContract,
    average_customer_charges: avgChargesContract,
    monthly_recurring_revenue: mrrContract,
    annualized_recurring_revenue: arrContract,
    historical_recorded_charges: {
      ...totalChargesContract,
      display_name: "Historical Recorded Charges",
    },
    average_mrr_per_customer: avgMrrContract,
    source_risk_score_records: sourceRiskScoreContract,
    predicted_churn_rate: predictedChurnRateContract,
    revenue_at_risk: revenueAtRiskContract,
  };

  // Cohort Canonical Computation
  const cohorts: CanonicalCohortMetric[] = [];

  if (selectedGroupingCol && totalCustomers > 0) {
    const rawGroups = new Map<string, typeof customers>();
    const idCol = mapping.customerId ?? "";
    const rowMap = new Map<string, Record<string, unknown>>();
    if (idCol && rows && rows.length > 0) {
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const val = r[idCol];
        if (val !== undefined && val !== null) {
          const id = String(val).trim();
          if (id && !rowMap.has(id)) {
            rowMap.set(id, r);
          }
        }
      }
    }

    customers.forEach(customer => {
      const row = idCol ? rowMap.get(customer.externalId) : undefined;
      const val = row ? String(row[selectedGroupingCol] ?? "").trim() : (customer.segment ?? "Uncategorized");
      const name = val || "Unspecified";
      if (!rawGroups.has(name)) rawGroups.set(name, []);
      rawGroups.get(name)!.push(customer);
    });

    const baselineChurnCount = churnedCountVal ?? 0;
    const baselineRate = churnRateVal ?? 0;

    const rawGroupData = Array.from(rawGroups.entries()).map(([cohortName, members]) => {
      const cohortCustomers = members.length;
      const cohortSharePct = (cohortCustomers / totalCustomers) * 100;

      let cohortChurned: number | null = null;
      let cohortChurnRate: number | null = null;
      let churnRateDeltaPp: number | null = null;
      let churnConcentrationPct: number | null = null;

      if (hasObservedChurn) {
        cohortChurned = members.filter(c => {
          const val = String(c.churned ?? "").trim().toLowerCase();
          return val === "true" || val === "1" || val === "yes";
        }).length;
        cohortChurnRate = (cohortChurned / cohortCustomers) * 100;
        churnRateDeltaPp = cohortChurnRate - baselineRate;
        churnConcentrationPct = baselineChurnCount > 0
          ? (cohortChurned / baselineChurnCount) * 100
          : 0;
      }

      let cohortCharges: number | null = null;
      let avgCohortCharges: number | null = null;
      let chargesSharePct: number | null = null;

      if (hasRevenue) {
        cohortCharges = members.reduce((sum, c) => {
          const n = Number(c.revenue ?? 0);
          return sum + (Number.isFinite(n) ? n : 0);
        }, 0);
        avgCohortCharges = cohortCustomers > 0 ? cohortCharges / cohortCustomers : 0;
        chargesSharePct = (totalChargesVal && totalChargesVal > 0)
          ? (cohortCharges / totalChargesVal) * 100
          : 0;
      }

      // Statistical Chi-Square 2x2 test
      const { pValue, relativeRisk, oddsRatio } = (hasObservedChurn && cohortChurned !== null && baselineRate > 0)
        ? calculate2x2PValue(cohortChurned, cohortCustomers, baselineChurnCount, totalCustomers)
        : { pValue: 1.0, relativeRisk: null, oddsRatio: null };

      // Stability: minimum 30 observations
      const stabilityPassed = cohortCustomers >= 30;

      return {
        cohort_name: cohortName,
        dimension_name: groupingDimension ?? "Segment",
        customers: cohortCustomers,
        population_share_pct: cohortSharePct,
        observed_churn_count: cohortChurned,
        observed_churn_rate_pct: cohortChurnRate,
        baseline_churn_rate_pct: churnRateVal,
        churn_rate_delta_pp: churnRateDeltaPp,
        relative_risk: relativeRisk,
        odds_ratio: oddsRatio,
        churn_concentration_pct: churnConcentrationPct,
        recorded_charges: cohortCharges,
        average_charges: avgCohortCharges,
        charges_share_pct: chargesSharePct,
        p_value_raw: pValue,
        sample_size: cohortCustomers,
        stability_passed: stabilityPassed,
      };
    });

    // Multiple testing correction across cohorts (Benjamini-Hochberg FDR)
    const rawPValues = rawGroupData.map(g => g.p_value_raw ?? 1.0);
    const adjustedPValues = benjaminiHochberg(rawPValues);

    rawGroupData.forEach((g, idx) => {
      const pAdj = adjustedPValues[idx];
      const isStatSig = pAdj < 0.05;

      let associationSummary = "Within normal statistical expectation relative to baseline";
      if (!g.stability_passed) {
        associationSummary = `Small sample size (N=${g.customers} < 30); statistical comparisons unreliable`;
      } else if (isStatSig && g.relative_risk !== null) {
        if (g.relative_risk >= 1.15) {
          associationSummary = `Historically elevated churn (+${(g.churn_rate_delta_pp ?? 0).toFixed(1)} pp, ${g.relative_risk.toFixed(2)}x baseline, p_adj < 0.05)`;
        } else if (g.relative_risk <= 0.85) {
          associationSummary = `Historically lower churn (${(g.churn_rate_delta_pp ?? 0).toFixed(1)} pp, ${g.relative_risk.toFixed(2)}x baseline, p_adj < 0.05)`;
        } else {
          associationSummary = `Statistically detectable rate divergence (${g.relative_risk.toFixed(2)}x baseline, p_adj < 0.05)`;
        }
      }

      cohorts.push({
        ...g,
        p_value_adj_fdr: pAdj,
        is_statistically_significant: isStatSig,
        association_summary: associationSummary,
      });
    });

    cohorts.sort((a, b) => b.customers - a.customers);
  }

  const all_metric_contracts: Record<string, CanonicalMetricContract<any>> = {
    totalCustomers: totalCustomersContract,
    activeCustomers: activeCustomersContract,
    newCustomers: newCustomersContract,
    churnedCustomers: churnedCustomersContract,
    observedChurnRate: baselineChurnRateContract,
    baselineChurnRate: baselineChurnRateContract,
    totalRecordedCharges: totalChargesContract,
    averageCustomerCharges: avgChargesContract,
    monthlyRecurringRevenue: mrrContract,
    annualizedRecurringRevenue: arrContract,
    historicalRecordedCharges: totalChargesContract,
    averageMrrPerCustomer: avgMrrContract,
    sourceRiskScore70Plus: sourceRiskScoreContract,
    sourceRiskScoreRecords: sourceRiskScoreContract,
    predictedChurnRate: predictedChurnRateContract,
    revenueAtRisk: revenueAtRiskContract,
  };

  return {
    portfolio,
    cohorts,
    grouping_dimension: groupingDimension,
    active_customer_count: activeCustomerCount,
    new_customer_count: newCustomerCount,
    historical_experiment: historicalExperiment,
    all_metric_contracts,
  };
}
