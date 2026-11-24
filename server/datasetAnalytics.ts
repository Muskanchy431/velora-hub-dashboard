import type { DatasetCustomerProfile } from "../drizzle/schema";
import type { DatasetMapping, ReadinessReport, DatasetRow } from "./datasetPipeline";
import { computeCanonicalMetrics } from "./canonicalMetricEngine";
import { buildExecutiveDecisionBrief } from "./decisionEngine";

type AnalyticsInput = {
  customers: DatasetCustomerProfile[];
  rows: Record<string, unknown>[];
  mapping: DatasetMapping;
  readiness: ReadinessReport;
};

function monthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function validDate(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const text = String(value ?? "").trim();
  if (!text || /^\d+(\.\d+)?$/.test(text)) return null;
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : new Date(parsed);
}

function numberValue(value: unknown) {
  const normalized = String(value ?? "").replace(/[₹,$\s]/g, "").replace(/,/g, "").replace(/%$/, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

/**
 * Filter dimensions suitable for dynamic customer segmentation:
 * Exclude identifiers, unique/near-unique fields, free text, dates.
 * Accept categorical dimensions with reasonable cardinality (2 to 25 unique values).
 */
export function findSuitableSegmentDimensions(rows: DatasetRow[], mapping: DatasetMapping): string[] {
  if (!rows.length) return [];
  const excludedFields = new Set<string>([
    mapping.customerId ?? "",
    mapping.name ?? "",
    mapping.email ?? "",
    mapping.date ?? "",
    mapping.orderId ?? "",
    mapping.revenue ?? "",
    mapping.totalCharges ?? "",
    mapping.monthlyCharges ?? "",
    mapping.riskScore ?? "",
    mapping.churned ?? "",
  ]);

  const candidateColumns = Object.keys(rows[0] || {}).filter(col => !excludedFields.has(col));
  const validDimensions: string[] = [];

  for (const col of candidateColumns) {
    const norm = normalizeHeader(col);
    if (/id|key|phone|uuid|email|address|street|zip|postal|date|time|stamp/i.test(norm)) continue;

    const values = rows.map(r => String(r[col] ?? "").trim()).filter(Boolean);
    const unique = new Set(values);
    // Ideal categorical segment: between 2 and 25 distinct values, and not 1:1 with rows
    if (unique.size >= 2 && unique.size <= 25 && unique.size < rows.length * 0.5) {
      validDimensions.push(col);
    }
  }

  const priorityOrder = ["contract", "internetservice", "paymentmethod", "segment", "lifecyclestage", "region"];
  validDimensions.sort((a, b) => {
    const idxA = priorityOrder.findIndex(p => normalizeHeader(a).includes(p));
    const idxB = priorityOrder.findIndex(p => normalizeHeader(b).includes(p));
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });

  return validDimensions;
}

export function calculateActiveDatasetAnalytics({ customers, rows, mapping, readiness }: AnalyticsInput) {
  // Determine grouping dimension
  const candidateDimensions = findSuitableSegmentDimensions(rows, mapping);
  const groupingDimension = mapping.contract
    ? "Contract"
    : mapping.internetService
    ? "Internet Service"
    : mapping.paymentMethod
    ? "Payment Method"
    : mapping.segment
    ? "Segment"
    : candidateDimensions[0] || null;

  const selectedGroupingCol = groupingDimension
    ? (mapping[groupingDimension.toLowerCase().replace(/\s+/g, "") as keyof DatasetMapping] ||
       candidateDimensions.find(c => normalizeHeader(c) === normalizeHeader(groupingDimension)) ||
       candidateDimensions[0])
    : null;

  // 1. CANONICAL METRIC ENGINE (Single Source of Truth)
  const canonical = computeCanonicalMetrics({
    customers,
    rows,
    mapping,
    readiness,
    groupingDimension,
    selectedGroupingCol,
  });

  const totalCustomers = canonical.portfolio.total_customers.result;
  const churnedCustomers = canonical.portfolio.churned_customers.result;
  const churnRate = canonical.portfolio.baseline_churn_rate.result;
  const totalRevenue = canonical.portfolio.total_recorded_charges.result;
  const revenueSemantics = canonical.portfolio.total_recorded_charges.display_name;
  const averageCustomerValue = canonical.portfolio.average_customer_charges.result;
  const sourceScore70PlusCustomers = canonical.portfolio.source_risk_score_records.result;
  const hasSourceRiskScore = canonical.portfolio.source_risk_score_records.availability === "AVAILABLE";

  const isChronologicalJourneyAvailable = Boolean(readiness?.journeys?.status === "ready");

  // 2. EXECUTIVE DECISION ENGINE (Finding Evaluation Framework & Decision Brief)
  const decisionBrief = buildExecutiveDecisionBrief({
    portfolio: canonical.portfolio,
    cohorts: canonical.cohorts,
    hasDate: Boolean(mapping.date),
    hasChronologicalEvents: isChronologicalJourneyAvailable,
    hasModel: false, // Strict governance: model required
    hasSourceRiskScore,
    groupingDimension,
  });

  // Financial series if chronological dates exist
  const revenueSourceColumn = mapping.totalCharges ?? mapping.revenue ?? mapping.monthlyCharges;
  const monthlyRevenue = (totalRevenue !== null && mapping.date && revenueSourceColumn)
    ? rows.reduce((groups, row) => {
        const date = validDate(row[mapping.date!]);
        const rev = numberValue(row[revenueSourceColumn]);
        if (!date || rev === null) return groups;
        const key = monthKey(date);
        groups.set(key, (groups.get(key) ?? 0) + rev);
        return groups;
      }, new Map<string, number>())
    : new Map<string, number>();

  const revenueSeries = Array.from(monthlyRevenue.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([period, revenue]) => ({ period, revenue }));

  // Source Risk Score Bands (if score exists)
  const validSourceScores = hasSourceRiskScore
    ? customers.map(c => (c.riskScore !== null && Number.isFinite(Number(c.riskScore))) ? Number(c.riskScore) : null).filter((s): s is number => s !== null)
    : [];

  const riskBands = (hasSourceRiskScore && validSourceScores.length > 0)
    ? [
        { label: "Source score 0–40", min: 0, max: 40 },
        { label: "Source score 40–70", min: 40, max: 70 },
        { label: "Source score 70–100", min: 70, max: 100 },
      ].map((band, index) => ({
        label: band.label,
        customers: validSourceScores.filter(score => index === 0 ? score >= band.min && score <= band.max : score > band.min && score <= band.max).length,
      }))
    : [];

  // Journey state
  const journey = isChronologicalJourneyAvailable
    ? {
        status: "ready" as const,
        reason: "Calculated from timestamped, sequential event/stage observations.",
        stages: [] as Array<{ name: string; customers: number }>,
        recognizedLifecycleEvents: 0,
        unrecognizedLifecycleEvents: 0,
        customerCount: 0,
      }
    : {
        status: "unavailable" as const,
        reason: "Lifecycle Journey Unavailable: No chronological customer event history was detected. Static attributes (Contract, Tenure) cannot be fabricated into lifecycle funnels.",
        stages: [] as Array<{ name: string; customers: number }>,
        recognizedLifecycleEvents: 0,
        unrecognizedLifecycleEvents: 0,
        customerCount: 0,
      };

  // Signal drivers
  const signalDrivers = mapping.primarySignal
    ? Array.from(customers.reduce((groups, c) => {
        const sig = c.primarySignal?.trim();
        if (!sig) return groups;
        if (!groups.has(sig)) groups.set(sig, []);
        groups.get(sig)!.push(c);
        return groups;
      }, new Map<string, DatasetCustomerProfile[]>()).entries()).map(([name, members]) => {
        const withScore = members.filter(m => m.riskScore !== null);
        const avgScore = withScore.length ? withScore.reduce((sum, m) => sum + Number(m.riskScore), 0) / withScore.length : null;
        return {
          name,
          customers: members.length,
          averageRisk: avgScore,
        };
      }).sort((a, b) => b.customers - a.customers).slice(0, 6)
    : [];

  // Alerts
  const alerts: Array<{ kind: string; title: string; detail: string; affectedCustomers: number }> = [];
  if (churnedCustomers !== null && churnedCustomers > 0) {
    alerts.push({
      kind: "churn",
      title: "Observed Historical Churn Recorded",
      detail: `${churnedCustomers.toLocaleString()} customer records (${churnRate?.toFixed(1)}%) are confirmed as churned in the active dataset.`,
      affectedCustomers: churnedCustomers,
    });
  }

  decisionBrief.findings.filter(f => (f.observedChurnRate ?? 0) > (churnRate ?? 0)).forEach(finding => {
    alerts.push({
      kind: "segment",
      title: `Elevated Observed Churn: ${finding.cohort}`,
      detail: `Accounts in '${finding.cohort}' show ${finding.observedChurnRate?.toFixed(1)}% observed churn (${finding.relativeRisk.toFixed(2)}x baseline, FDR q < 0.05).`,
      affectedCustomers: finding.population,
    });
  });

  const evidenceBackedCohorts = canonical.cohorts
    .filter(s => s.is_statistically_significant && (s.relative_risk ?? 1) >= 1.15)
    .map(s => ({
      name: `${s.cohort_name} Retention Cohort`,
      targetDimension: groupingDimension ?? "Segment",
      categoryValue: s.cohort_name,
      customers: s.customers,
      relativeRisk: s.relative_risk,
      observedChurnRate: s.observed_churn_rate_pct,
      chargesExposed: s.recorded_charges,
    }));

  const observedDates = customers.map(c => c.lastObservedAt).filter((d): d is Date => Boolean(d));
  const minimumDate = observedDates.length ? new Date(Math.min(...observedDates.map(d => d.getTime()))) : null;
  const maximumDate = observedDates.length ? new Date(Math.max(...observedDates.map(d => d.getTime()))) : null;

  return {
    totalCustomers,
    totalRevenue,
    revenueSemantics,
    activeCustomers: canonical.active_customer_count,
    newCustomers: canonical.new_customer_count,
    churnedCustomers,
    churnRate,
    sourceScore70PlusCustomers,
    hasSourceRiskScore,
    revenueAtRisk: null,
    averageCustomerValue,
    monthlyRecurringRevenue: canonical.portfolio.monthly_recurring_revenue?.result ?? null,
    annualizedRecurringRevenue: canonical.portfolio.annualized_recurring_revenue?.result ?? null,
    historicalRecordedCharges: canonical.portfolio.historical_recorded_charges?.result ?? null,
    averageMrrPerCustomer: canonical.portfolio.average_mrr_per_customer?.result ?? null,
    historicalExperiment: canonical.historical_experiment ?? null,
    minimumDate,
    maximumDate,
    decisionBrief,
    canonicalPortfolio: canonical.portfolio,
    segments: canonical.cohorts.map(s => ({
      name: s.cohort_name,
      customers: s.customers,
      populationShare: s.population_share_pct,
      revenue: s.recorded_charges,
      averageValue: s.average_charges,
      churnedCustomers: s.observed_churn_count,
      churnRate: s.observed_churn_rate_pct,
      churnRateDelta: s.churn_rate_delta_pp,
      relativeRisk: s.relative_risk,
      churnConcentration: s.churn_concentration_pct,
      isStatisticallySignificant: s.is_statistically_significant,
      isMateriallyMeaningful: Math.abs(s.churn_rate_delta_pp ?? 0) >= 3.0 && s.stability_passed,
      associationLabel: s.association_summary,
    })),
    riskBands,
    signalDrivers,
    revenueSeries,
    groupingDimension,
    journey,
    alerts,
    evidenceBackedCohorts,
    metrics: canonical.all_metric_contracts,
  };
}
