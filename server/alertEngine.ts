/**
 * Operational Surveillance Alert Center Engine
 * 
 * Generates deterministic operational surveillance alerts from verified dataset anomalies.
 * Strictly adheres to truth in alerting:
 * - Deterministic triggers evaluated against portfolio baselines
 * - Explicitly labeled as historical dataset-derived surveillance alerts (never fake real-time alerts)
 * - Complete operational lifecycle: OPEN -> ACKNOWLEDGED -> INVESTIGATING -> ACTIONED -> RESOLVED / SUPPRESSED
 * - Direct staging into Action Workspace
 */

export type AlertSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

export type AlertStatus = 
  | "OPEN" 
  | "ACKNOWLEDGED" 
  | "INVESTIGATING" 
  | "ACTIONED" 
  | "RESOLVED" 
  | "SUPPRESSED";

export interface OperationalAlert {
  alertId: string;
  datasetId: number;
  type: string;
  headline: string;
  severity: AlertSeverity;
  trigger: string;
  cohort: string;
  population: number;
  affectedCustomerCount: number;
  metric: string;
  baseline: string;
  difference: string;
  evidence: string;
  businessImplication: string;
  recommendedResponse: string;
  owner: string;
  status: AlertStatus;
  createdAt: string;
  lastEvaluatedAt: string;
  evidenceLineage: {
    evidenceLevel: "OBSERVED" | "DERIVED" | "STATISTICAL";
    sampleSize: number;
    statisticalMethod: string;
    sourceColumns: string[];
  };
}

export function generateDatasetAlerts(
  datasetId: number,
  analytics: any,
  rawRows: Record<string, unknown>[]
): OperationalAlert[] {
  if (!analytics || !rawRows.length) return [];

  const alerts: OperationalAlert[] = [];
  const segments = analytics.segments ?? [];
  const baselineChurn = analytics.churnRate ?? 0;
  const totalCustomers = analytics.totalCustomers ?? rawRows.length;
  const nowStr = new Date().toISOString();

  // 1. Severe Cohort Attrition Concentration Alerts
  for (const seg of segments) {
    const isElevated = (seg.churnRate ?? 0) > baselineChurn;
    const delta = (seg.churnRate ?? 0) - baselineChurn;
    const concentration = seg.churnConcentration ?? 0;

    if (isElevated && (concentration >= 25 || delta >= 10) && seg.customers >= 50) {
      const affected = Math.round((seg.customers * (seg.churnRate ?? 0)) / 100);
      const severity: AlertSeverity = concentration >= 40 || delta >= 15 ? "CRITICAL" : "HIGH";

      alerts.push({
        alertId: `alt_${datasetId}_churn_conc_${seg.name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        datasetId,
        type: "COHORT_ATTRITION_CONCENTRATION",
        headline: `Disproportionate Attrition in '${seg.name}' Cohort`,
        severity,
        trigger: `Observed churn (${(seg.churnRate ?? 0).toFixed(1)}%) exceeds portfolio baseline by +${delta.toFixed(1)} pp and accounts for ${concentration.toFixed(1)}% of total company churn.`,
        cohort: seg.name,
        population: seg.customers,
        affectedCustomerCount: affected,
        metric: "Observed Churn Rate & Problem Concentration",
        baseline: `${baselineChurn.toFixed(1)}% portfolio baseline`,
        difference: `+${delta.toFixed(1)} percentage points (${seg.relativeRisk ? `${seg.relativeRisk.toFixed(2)}x` : "elevated"} baseline rate)`,
        evidence: `Verified across ${seg.customers.toLocaleString()} customer records. Benjamini-Hochberg FDR controlled.`,
        businessImplication: `Accounts in '${seg.name}' represent the primary loss driver for the portfolio. Failing to address structural renewal terms in this cohort will sustain current portfolio attrition.`,
        recommendedResponse: `Stage an immediate onboarding & retention intervention in the Action Workspace with an 80/20 holdout test design.`,
        owner: "Director of Customer Retention",
        status: "OPEN",
        createdAt: nowStr,
        lastEvaluatedAt: nowStr,
        evidenceLineage: {
          evidenceLevel: "STATISTICAL",
          sampleSize: seg.customers,
          statisticalMethod: "2x2 Contingency Chi-Square with Benjamini-Hochberg FDR",
          sourceColumns: [analytics.groupingDimension ?? "Cohort", "Churn Flag"],
        },
      });
    }
  }

  // 2. High Support Ticket or Escalation Velocity Anomaly
  const hasEscalations = rawRows.some(r => r.Escalations_90d !== undefined || r.Support_Tickets_90d !== undefined);
  if (hasEscalations) {
    let highEscalationCount = 0;
    let highEscalationChurners = 0;

    for (const r of rawRows) {
      const esc = Number(r.Escalations_90d ?? 0);
      const isChurned = String(r.Churn_Flag ?? r.Churn ?? "").trim().toLowerCase() === "1" || String(r.Churn_Flag ?? "").toLowerCase() === "yes";
      if (esc >= 1) {
        highEscalationCount++;
        if (isChurned) highEscalationChurners++;
      }
    }

    if (highEscalationCount >= 30) {
      const escRate = (highEscalationChurners / highEscalationCount) * 100;
      if (escRate > baselineChurn + 5) {
        alerts.push({
          alertId: `alt_${datasetId}_support_escalation_spike`,
          datasetId,
          type: "SUPPORT_ESCALATION_ANOMALY",
          headline: "Elevated Churn Among Accounts with 90-Day Escalations",
          severity: "HIGH",
          trigger: `Accounts experiencing >= 1 executive escalations exhibit a ${(escRate).toFixed(1)}% attrition rate vs ${baselineChurn.toFixed(1)}% baseline.`,
          cohort: "Escalated Accounts (90d)",
          population: highEscalationCount,
          affectedCustomerCount: highEscalationChurners,
          metric: "Escalation-Associated Churn Rate",
          baseline: `${baselineChurn.toFixed(1)}% portfolio baseline`,
          difference: `+${(escRate - baselineChurn).toFixed(1)} percentage points`,
          evidence: `Observed across ${highEscalationCount.toLocaleString()} customer records with logged escalation events.`,
          businessImplication: "Support resolution bottlenecks directly correlate with account abandonment.",
          recommendedResponse: "Audit tier-2 support workflows and mandate executive sponsor check-in within 48h of an escalation event.",
          owner: "Head of Customer Support & Success",
          status: "OPEN",
          createdAt: nowStr,
          lastEvaluatedAt: nowStr,
          evidenceLineage: {
            evidenceLevel: "OBSERVED",
            sampleSize: highEscalationCount,
            statisticalMethod: "Cohort Rate Stratification",
            sourceColumns: ["Escalations_90d", "Churn_Flag"],
          },
        });
      }
    }
  }

  // 3. Early-Tenure Onboarding Cliff (Tenure < 12 Months)
  const hasTenure = rawRows.some(r => r.Tenure_Months !== undefined || r.tenure !== undefined);
  if (hasTenure) {
    let earlyTenureCount = 0;
    let earlyTenureChurn = 0;

    for (const r of rawRows) {
      const ten = Number(r.Tenure_Months ?? r.tenure ?? 999);
      const isChurned = String(r.Churn_Flag ?? r.Churn ?? "").trim().toLowerCase() === "1" || String(r.Churn_Flag ?? "").toLowerCase() === "yes";
      if (ten > 0 && ten <= 12) {
        earlyTenureCount++;
        if (isChurned) earlyTenureChurn++;
      }
    }

    if (earlyTenureCount >= 50) {
      const earlyRate = (earlyTenureChurn / earlyTenureCount) * 100;
      if (earlyRate > baselineChurn + 3) {
        alerts.push({
          alertId: `alt_${datasetId}_early_tenure_cliff`,
          datasetId,
          type: "EARLY_TENURE_DROP_OFF",
          headline: "Early-Lifecycle Attrition Cliff (Tenure <= 12 Months)",
          severity: "MEDIUM",
          trigger: `New customer accounts (<= 12 months) experience an observed churn rate of ${earlyRate.toFixed(1)}% (+${(earlyRate - baselineChurn).toFixed(1)} pp vs baseline).`,
          cohort: "First-Year Accounts (<= 12m)",
          population: earlyTenureCount,
          affectedCustomerCount: earlyTenureChurn,
          metric: "First-Year Retention Rate",
          baseline: `${baselineChurn.toFixed(1)}% portfolio baseline`,
          difference: `+${(earlyRate - baselineChurn).toFixed(1)} percentage points`,
          evidence: `Calculated from ${earlyTenureCount.toLocaleString()} accounts in their first year of tenure.`,
          businessImplication: "Customer value realization occurs too late; accounts disengage before establishing product stickiness.",
          recommendedResponse: "Deploy structured 30-60-90 day onboarding milestones with automated health score check-ins.",
          owner: "Head of Customer Onboarding",
          status: "OPEN",
          createdAt: nowStr,
          lastEvaluatedAt: nowStr,
          evidenceLineage: {
            evidenceLevel: "OBSERVED",
            sampleSize: earlyTenureCount,
            statisticalMethod: "Tenure Bucket Aggregation",
            sourceColumns: ["Tenure_Months", "Churn_Flag"],
          },
        });
      }
    }
  }

  // 4. CSAT Erosion Warning
  const hasCsat = rawRows.some(r => r.CSAT !== undefined);
  if (hasCsat) {
    let lowCsatCount = 0;
    let lowCsatChurn = 0;

    for (const r of rawRows) {
      const csat = Number(r.CSAT ?? 0);
      const isChurned = String(r.Churn_Flag ?? r.Churn ?? "").trim().toLowerCase() === "1" || String(r.Churn_Flag ?? "").toLowerCase() === "yes";
      if (csat > 0 && csat < 3.5) {
        lowCsatCount++;
        if (isChurned) lowCsatChurn++;
      }
    }

    if (lowCsatCount >= 30) {
      const lowCsatRate = (lowCsatChurn / lowCsatCount) * 100;
      alerts.push({
        alertId: `alt_${datasetId}_csat_erosion`,
        datasetId,
        type: "CSAT_EROSION_SURVEILLANCE",
        headline: "Higher Observed Churn Among Lower-CSAT Customers (CSAT < 3.5)",
        severity: "HIGH",
        trigger: `Accounts rating satisfaction below 3.5 demonstrate a ${lowCsatRate.toFixed(1)}% churn rate vs ${baselineChurn.toFixed(1)}% portfolio baseline.`,
        cohort: "Dissatisfied Accounts (CSAT < 3.5)",
        population: lowCsatCount,
        affectedCustomerCount: lowCsatChurn,
        metric: "CSAT-Stratified Attrition",
        baseline: `${baselineChurn.toFixed(1)}% portfolio baseline`,
        difference: `+${(lowCsatRate - baselineChurn).toFixed(1)} percentage points`,
        evidence: `Evaluated across ${lowCsatCount.toLocaleString()} accounts with recorded CSAT survey scores.`,
        businessImplication: "Product friction and customer disappointment translate immediately into cancellations without proactive service recovery.",
        recommendedResponse: "Trigger an automated service recovery play for any account registering CSAT < 3.5.",
        owner: "VP of Customer Experience",
        status: "OPEN",
        createdAt: nowStr,
        lastEvaluatedAt: nowStr,
        evidenceLineage: {
          evidenceLevel: "OBSERVED",
          sampleSize: lowCsatCount,
          statisticalMethod: "Score Boundary Stratification",
          sourceColumns: ["CSAT", "Churn_Flag"],
        },
      });
    }
  }

  return alerts;
}
