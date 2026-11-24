/**
 * Velora Hub Evidence Engine
 *
 * Core Axiom:
 *   Observed != Associated != Predicted != Causal != Financially Exposed
 *
 * Metric Contract:
 *   Two dimensions:
 *     1. evidence_type: SOURCE | DERIVED | ASSOCIATION | PREDICTION | CONFIGURATION
 *     2. availability: AVAILABLE | UNAVAILABLE | NOT_COMPUTABLE | MODEL_REQUIRED | CONFIGURATION_REQUIRED | INSUFFICIENT_EVIDENCE
 */

export type MetricEvidenceType =
  | "SOURCE"
  | "DERIVED"
  | "ASSOCIATION"
  | "PREDICTION"
  | "CONFIGURATION";

export type MetricAvailability =
  | "AVAILABLE"
  | "UNAVAILABLE"
  | "NOT_COMPUTABLE"
  | "MODEL_REQUIRED"
  | "CONFIGURATION_REQUIRED"
  | "INSUFFICIENT_EVIDENCE";

export type MetricUnit =
  | "count"
  | "percentage"
  | "native_currency"
  | "ratio"
  | "unverified_score"
  | "none";

export interface MetricContract<T = number | string | null> {
  metric_id: string;
  display_name: string;
  value: T;
  evidence_type: MetricEvidenceType;
  availability: MetricAvailability;
  unit: MetricUnit;
  source_fields: string[];
  calculation_definition: string;
  population_definition: string;
  assumptions: string[];
  limitations: string[];
  provenance: string;
}

export interface DatasetCapabilityProfile {
  hasCustomerIdentity: boolean;
  customerGrain: "unique_entities" | "event_transactions" | "mixed_duplicates";
  hasObservedChurn: boolean;
  hasDate: boolean;
  hasChronologicalEvents: boolean;
  hasFinancialField: boolean;
  financialSemantics: "recorded_charges" | "recurring_charges" | "cumulative_charges" | "unverified";
  currency: string | null;
  hasSourceRiskScore: boolean;
  sourceRiskScoreVerified: boolean;
  isPredictiveTargetValid: boolean;
  observationCount: number;
  isModelReady: boolean;
  isJourneyReady: boolean;
  isFinancialAnalysisReady: boolean;
}

export interface SegmentStatisticalProfile {
  name: string;
  customers: number;
  populationShare: number;
  observedChurnCount: number | null;
  observedChurnRate: number | null;
  baselineChurnRate: number | null;
  churnRateDelta: number | null;
  relativeRisk: number | null; // Risk Ratio = GroupRate / BaselineRate
  oddsRatio: number | null;
  pValueRaw: number | null;
  pValueAdj: number | null; // Benjamini-Hochberg adjusted
  isStatisticallySignificant: boolean;
  isMateriallyMeaningful: boolean;
  associationLabel: string;
  recordedCharges: number | null;
  averageRecordedCharges: number | null;
}

/**
 * Calculates Benjamini-Hochberg (FDR) adjusted p-values.
 * Controls False Discovery Rate across multiple cohort hypotheses.
 */
export function benjaminiHochberg(pValues: number[]): number[] {
  const n = pValues.length;
  if (n === 0) return [];
  const indexed = pValues.map((p, index) => ({ p, index }));
  indexed.sort((a, b) => a.p - b.p);

  const adjusted = new Array<number>(n);
  let minAdj = 1.0;

  for (let i = n - 1; i >= 0; i--) {
    const rank = i + 1;
    const rawP = indexed[i].p;
    const adj = Math.min(1.0, (rawP * n) / rank);
    minAdj = Math.min(minAdj, adj);
    adjusted[indexed[i].index] = minAdj;
  }

  return adjusted;
}

/**
 * Normal approximation for Chi-Square test of 2x2 table:
 *   [ [churnGroup, notChurnGroup], [churnRest, notChurnRest] ]
 */
export function calculate2x2PValue(
  groupChurn: number,
  groupTotal: number,
  popChurn: number,
  popTotal: number
): { pValue: number; relativeRisk: number | null; oddsRatio: number | null } {
  if (groupTotal <= 0 || popTotal <= groupTotal || popChurn < 0) {
    return { pValue: 1.0, relativeRisk: null, oddsRatio: null };
  }

  const a = groupChurn;
  const b = groupTotal - groupChurn;
  const c = popChurn - groupChurn;
  const d = (popTotal - groupTotal) - c;

  if (a < 0 || b < 0 || c < 0 || d < 0) {
    return { pValue: 1.0, relativeRisk: null, oddsRatio: null };
  }

  const groupRate = groupChurn / groupTotal;
  const baselineRate = popTotal > 0 ? popChurn / popTotal : 0;

  const relativeRisk = baselineRate > 0 ? groupRate / baselineRate : null;
  const oddsRatio = (b > 0 && c > 0) ? (a * d) / (b * c) : null;

  // Chi-square test with Yates' continuity correction
  const N = popTotal;
  const numerator = Math.max(0, Math.abs(a * d - b * c) - N / 2);
  const denominator = (a + b) * (c + d) * (a + c) * (b + d);

  if (denominator <= 0) {
    return { pValue: 1.0, relativeRisk, oddsRatio };
  }

  const chiSquare = (N * (numerator * numerator)) / denominator;

  // Approximate p-value from chi-square (1 df) using complementary error function approx
  const z = Math.sqrt(chiSquare);
  const t = 1 / (1 + 0.2316419 * z);
  const poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const phi = (1 / Math.sqrt(2 * Math.PI)) * Math.exp(-0.5 * z * z);
  const oneTailed = phi * poly;
  const pValue = Math.min(1.0, Math.max(0.0, 2 * oneTailed));

  return { pValue, relativeRisk, oddsRatio };
}
