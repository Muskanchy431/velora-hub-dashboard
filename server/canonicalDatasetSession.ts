/**
 * Canonical Dataset Session & Repositories Architecture
 * 
 * Enforces the Single Canonical Dataset Architecture:
 * - ActiveDatasetSession
 * - DatasetVersion
 * - DatasetProfile
 * - SemanticMapping
 * - DataQualityProfile
 * - MetricCatalog
 * - FindingRepository
 * - ActionRepository
 * 
 * Guarantees that every route in Velora Hub consumes the exact same active dataset,
 * eliminates duplicate profiling, and maintains persistent action lifecycle states.
 */

import type { CanonicalMetricContract } from "./canonicalMetricEngine";
import type { DecisionFinding } from "./decisionEngine";
import type { DatasetField, DatasetMapping, ColumnProfile, QualityReport } from "./datasetPipeline";

export type AnalyticalGrain = "unique_customer_entities" | "event_transactions" | "mixed_duplicates";

export type ActionLifecycleState = 
  | "DISCOVERED"
  | "EVIDENCE_READY"
  | "DRAFT"
  | "READY"
  | "READY_FOR_DESIGN"
  | "SCHEDULED"
  | "RUNNING"
  | "MEASURING"
  | "EVALUATED"
  | "COMPLETED"
  | "STOPPED"
  | "BLOCKED";

export interface LiveTestPreconditionValidation {
  ready: boolean;
  isValid: boolean;
  blockers: string[];
  checks: {
    targetPopulation: boolean;
    intervention: boolean;
    treatmentDefinition: boolean;
    controlHoldout: boolean;
    assignmentMechanism: boolean;
    primaryKpi: boolean;
    measurementWindow: boolean;
    successCriteria: boolean;
    guardrails: boolean;
    owner: boolean;
    executionConfiguration: boolean;
  };
  checkedElements: {
    targetPopulation: boolean;
    intervention: boolean;
    treatmentDefinition: boolean;
    controlHoldout: boolean;
    assignmentMechanism: boolean;
    primaryKpi: boolean;
    measurementWindow: boolean;
    successCriteria: boolean;
    guardrails: boolean;
    owner: boolean;
    executionConfiguration: boolean;
  };
}

export interface ExecutionPackageContract {
  actionId: string;
  version: string;
  status: ActionLifecycleState;
  businessProblem: string;
  targetPopulation: {
    definition: string;
    totalEligible: number;
    treatmentCount: number;
    controlCount: number;
  };
  evidence: {
    summary: string;
    evidenceIds: string[];
    evidenceType: string;
  };
  hypothesis: string;
  intervention: {
    definition: string;
    actionClassification: string;
  };
  experimentDesign: {
    controlSplitPct: number;
    allocationMethod: string;
    hashSeed: string;
  };
  measurementPlan: {
    primaryKpi: string;
    secondaryKpis: string[];
    window: string;
  };
  guardrails: string;
  owner: string;
  timeline: string;
  readiness: LiveTestPreconditionValidation;
}

export type ActionClassification =
  | "Experimental"
  | "Operational"
  | "Investigative"
  | "Informational";

export interface ControlGroupDesign {
  enabled: boolean;
  controlSplitPct: number; // e.g. 20 for 80/20 split
  allocationMethod: "randomized_hash" | "stratified" | "none";
  minimumDetectableEffectPp: number;
  statisticalThreshold: number; // e.g. 0.05
}

export type CustomerQueueExecutionStatus =
  | "UNASSIGNED"
  | "READY"
  | "ASSIGNED"
  | "CONTACTED"
  | "INTERVENTION_DELIVERED"
  | "OUTCOME_PENDING"
  | "OUTCOME_RECORDED";

export interface CustomerActionQueueItem {
  customerId: string;
  accountName?: string;
  actionId: string;
  cohort: string;
  targetStatus: string;
  eligibility: string;
  assignedTreatment: "TREATMENT" | "CONTROL";
  owner: string;
  executionStatus: CustomerQueueExecutionStatus;
  actionTimestamp: string | null;
  outcomeStatus: "PENDING" | "RECORDED" | "UNAVAILABLE";
  outcome: "RETAINED" | "CHURNED" | null;
  observedCharges?: number | null;
  tenureMonths?: number | null;
  contractType?: string | null;
}

export interface ActionAuditEntry {
  timestamp: string;
  action: string;
  user: string;
  details?: string;
}

export interface ActionEntity {
  id: string;
  findingId: string;
  evidenceIds?: string[];
  datasetId: number;
  datasetVersionId: string;
  title: string;
  targetCohort: string;
  eligiblePopulation: number;
  actionClassification: ActionClassification;
  businessProblem: string;
  evidenceSummary: string;
  targetPopulationDefinition: string;
  whyThisPopulation: string;
  interventionHypothesis: string;
  interventionDefinition: string;
  owner: string;
  timing: string;
  executionPlan: string;
  primaryKpi: string;
  secondaryKpis: string[];
  guardrails: string;
  controlGroupDesign: ControlGroupDesign;
  successCriteria: string;
  status: ActionLifecycleState;

  // Execution tracking
  startedAt?: string | null;
  completedAt?: string | null;
  executionId?: string | null;
  executionPackage?: {
    generatedAt: string;
    targetCount: number;
    treatmentCount: number;
    controlCount: number;
    hashSeed: string;
    instructions: string;
  } | null;
  executionPackageContract?: ExecutionPackageContract | null;

  // Economic & Evaluation results
  unitInterventionCost?: number | null; // e.g. $15 per treated customer
  annualCustomerValue?: number | null; // e.g. derived or configured average charges/MRR
  results?: {
    incrementalRetentionRate?: number;
    treatmentCount?: number;
    treatmentRetainedCount?: number;
    treatmentRetentionRate?: number;
    controlCount?: number;
    controlRetainedCount?: number;
    controlRetentionRate?: number;
    treatmentEffect?: number; // Treatment % - Control %
    incrementalRetainedAccounts?: number;
    grossEconomicValue?: number;
    totalInterventionCost?: number;
    netEconomicImpact?: number;
    roiPercentage?: number | null;
    evaluatedAt?: string;
    conclusion?: string;
  };

  auditTrail: ActionAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ActiveDatasetSession {
  datasetId: number;
  datasetVersionId: string;
  ownerOpenId: string;
  datasetName: string;
  rowCount: number;
  activatedAt: string;
}

export interface DatasetVersion {
  versionId: string;
  datasetId: number;
  checksum: string;
  rowCount: number;
  createdAt: string;
}

export interface DatasetProfile {
  columns: ColumnProfile[];
  analyticalGrain: AnalyticalGrain;
  rowCount: number;
}

export interface MetricCatalog {
  metrics: Record<string, CanonicalMetricContract<any>>;
  materializedAt: string;
  datasetVersionId: string;
}

export interface FindingRepository {
  executiveFindings: DecisionFinding[];
  secondaryFindings: DecisionFinding[];
  evaluatedAt: string;
  datasetVersionId: string;
}

export interface MaterializedAnalyticsSnapshot {
  session: ActiveDatasetSession;
  version: DatasetVersion;
  profile: DatasetProfile;
  mapping: DatasetMapping;
  quality: QualityReport;
  metricCatalog: MetricCatalog;
  findings: FindingRepository;
}

/**
 * Valid action state transition matrix (11-state machine)
 */
export const VALID_ACTION_TRANSITIONS: Record<ActionLifecycleState, ActionLifecycleState[]> = {
  DISCOVERED: ["EVIDENCE_READY", "DRAFT", "STOPPED", "BLOCKED"],
  EVIDENCE_READY: ["DRAFT", "READY_FOR_DESIGN", "READY", "STOPPED", "BLOCKED"],
  DRAFT: ["READY_FOR_DESIGN", "READY", "SCHEDULED", "STOPPED", "BLOCKED"],
  READY_FOR_DESIGN: ["READY", "SCHEDULED", "RUNNING", "DRAFT", "STOPPED", "BLOCKED"],
  READY: ["SCHEDULED", "RUNNING", "READY_FOR_DESIGN", "DRAFT", "STOPPED", "BLOCKED"],
  SCHEDULED: ["RUNNING", "READY", "READY_FOR_DESIGN", "STOPPED", "BLOCKED"],
  RUNNING: ["MEASURING", "COMPLETED", "EVALUATED", "STOPPED", "BLOCKED"],
  MEASURING: ["EVALUATED", "COMPLETED", "STOPPED", "BLOCKED"],
  EVALUATED: ["COMPLETED", "READY_FOR_DESIGN", "READY", "STOPPED"],
  COMPLETED: ["EVALUATED", "RUNNING", "DRAFT"],
  STOPPED: ["DRAFT", "READY_FOR_DESIGN", "READY", "SCHEDULED"],
  BLOCKED: ["DRAFT", "READY_FOR_DESIGN", "READY", "STOPPED"],
};

export function canTransitionAction(current: ActionLifecycleState, next: ActionLifecycleState): boolean {
  return VALID_ACTION_TRANSITIONS[current]?.includes(next) ?? false;
}

/**
 * Validates all 11 mandatory preconditions before a Live Test or Execution Package can proceed.
 */
export function validateLiveTestPreconditions(action: ActionEntity): LiveTestPreconditionValidation {
  const blockers: string[] = [];

  // 1. Target Population
  const hasTargetPop = Boolean(
    action.targetPopulationDefinition &&
    action.targetPopulationDefinition.trim().length > 0 &&
    action.eligiblePopulation > 0
  );
  if (!hasTargetPop) {
    blockers.push("Target population is not defined or has 0 eligible customer accounts.");
  }

  // 2. Intervention
  const hasIntervention = Boolean(
    action.title &&
    action.title.trim().length > 0 &&
    !action.title.includes("NOT CONFIGURED")
  );
  if (!hasIntervention) {
    blockers.push("Intervention title and objective are unconfigured.");
  }

  // 3. Treatment Definition
  const hasTreatmentDef = Boolean(
    action.interventionDefinition &&
    action.interventionDefinition.trim().length > 0 &&
    !action.interventionDefinition.includes("NOT CONFIGURED")
  );
  if (!hasTreatmentDef) {
    blockers.push("Treatment definition and specific outreach steps are missing.");
  }

  // 4. Control Holdout
  const hasControlHoldout = Boolean(
    action.controlGroupDesign &&
    action.controlGroupDesign.enabled &&
    action.controlGroupDesign.controlSplitPct > 0
  );
  if (!hasControlHoldout) {
    blockers.push("Randomized control holdout is disabled or has a 0% split.");
  }

  // 5. Assignment Mechanism
  const hasAssignmentMech = Boolean(
    action.controlGroupDesign?.allocationMethod &&
    action.controlGroupDesign.allocationMethod !== "none"
  );
  if (!hasAssignmentMech) {
    blockers.push("Deterministic assignment mechanism (e.g. randomized hash) is unassigned.");
  }

  // 6. Primary KPI
  const hasPrimaryKpi = Boolean(
    action.primaryKpi &&
    action.primaryKpi.trim().length > 0 &&
    !action.primaryKpi.includes("NOT CONFIGURED")
  );
  if (!hasPrimaryKpi) {
    blockers.push("Primary evaluation KPI is undefined.");
  }

  // 7. Measurement Window
  const hasTiming = Boolean(
    action.timing &&
    action.timing.trim().length > 0 &&
    !action.timing.includes("NOT CONFIGURED")
  );
  if (!hasTiming) {
    blockers.push("Measurement evaluation window (e.g. 60 or 90 days) is unconfigured.");
  }

  // 8. Success Criteria
  const hasSuccessCrit = Boolean(
    action.successCriteria &&
    action.successCriteria.trim().length > 0 &&
    !action.successCriteria.includes("NOT CONFIGURED")
  );
  if (!hasSuccessCrit) {
    blockers.push("Quantitative success criteria are undefined.");
  }

  // 9. Guardrails
  const hasGuardrails = Boolean(
    action.guardrails &&
    action.guardrails.trim().length > 0 &&
    !action.guardrails.includes("NOT CONFIGURED")
  );
  if (!hasGuardrails) {
    blockers.push("Operational guardrails and stop criteria are undefined.");
  }

  // 10. Owner
  const hasOwner = Boolean(
    action.owner &&
    action.owner.trim().length > 0 &&
    !action.owner.includes("NOT CONFIGURED")
  );
  if (!hasOwner) {
    blockers.push("Operational executive owner is unassigned.");
  }

  // 11. Execution Configuration
  const hasExecutionConfig = Boolean(
    action.executionPlan &&
    action.executionPlan.trim().length > 0 &&
    !action.executionPlan.includes("NOT CONFIGURED")
  );
  if (!hasExecutionConfig) {
    blockers.push("Execution delivery configuration is missing.");
  }

  const checks = {
    targetPopulation: hasTargetPop,
    intervention: hasIntervention,
    treatmentDefinition: hasTreatmentDef,
    controlHoldout: hasControlHoldout,
    assignmentMechanism: hasAssignmentMech,
    primaryKpi: hasPrimaryKpi,
    measurementWindow: hasTiming,
    successCriteria: hasSuccessCrit,
    guardrails: hasGuardrails,
    owner: hasOwner,
    executionConfiguration: hasExecutionConfig,
  };

  return {
    ready: blockers.length === 0,
    isValid: blockers.length === 0,
    blockers,
    checks,
    checkedElements: checks,
  };
}

/**
 * Creates a fully formed ActionEntity from a validated decision finding.
 */
export function createActionFromFinding(
  finding: DecisionFinding,
  datasetId: number,
  versionId: string
): ActionEntity {
  const isElevated = (finding.observedChurnRate ?? 0) > (finding.baselineChurnRate ?? 0);
  const classification = finding.dimensions?.actionability?.classification ?? (isElevated ? "Experimental" : "Operational");

  const absDelta = Math.abs(finding.churnRateDelta ?? 0);
  const relRisk = finding.relativeRisk ?? 1.0;
  const churnConc = finding.dimensions?.concentration?.churn_share_pct ?? null;

  const title = `${finding.cohort} Retention Intervention`;
  const businessProblem = isElevated
    ? `Accounts in the '${finding.cohort}' cohort demonstrate historically elevated churn of ${(finding.observedChurnRate ?? 0).toFixed(1)}% vs ${(finding.baselineChurnRate ?? 0).toFixed(1)}% baseline (${relRisk.toFixed(2)}x portfolio rate)${churnConc ? `, concentrating ${churnConc.toFixed(1)}% of company churn` : ""}.`
    : `Investigate measurable operational and telemetry differences in '${finding.cohort}' compared to higher-attrition cohorts.`;

  const evidenceSummary = `Observed Churn: ${(finding.observedChurnRate ?? 0).toFixed(1)}% (Baseline: ${(finding.baselineChurnRate ?? 0).toFixed(1)}%, Δ: ${finding.churnRateDelta && finding.churnRateDelta >= 0 ? "+" : ""}${finding.churnRateDelta?.toFixed(1)} pp). Population: N = ${finding.population.toLocaleString()} (${finding.populationShare?.toFixed(1)}% share). Statistical Significance: FDR q = ${finding.dimensions?.evidence_strength?.fdr_q_value?.toFixed(4) ?? "N/A"}.`;

  const hypothesis = isElevated
    ? `Because accounts in the '${finding.cohort}' cohort experience historically elevated churn (${(finding.observedChurnRate ?? 0).toFixed(1)}% vs ${(finding.baselineChurnRate ?? 0).toFixed(1)}% baseline), providing structured onboarding check-ins and tailored service reviews will remove early friction and reduce observed cancellations.`
    : `Because accounts in '${finding.cohort}' sustain low observed churn (${(finding.observedChurnRate ?? 0).toFixed(1)}%), identifying the product workflows and service touchpoints common to this cohort will inform onboarding standards for newly acquired accounts.`;

  const interventionDefinition = classification === "Experimental"
    ? `Stage a randomized holdout test: 80% treated accounts receive proactive customer success outreach; 20% control accounts receive standard handling.`
    : `Stage an operational customer success outreach program for all active accounts in '${finding.cohort}'.`;

  const primaryKpi = "90-Day Account Retention Rate";
  const secondaryKpis = ["Customer Satisfaction (CSAT)", "Feature Adoption Rate", "Net Churn Rate"];
  const guardrails = "Maintain gross margin ≥ 65%; Stop intervention if CSAT falls below 80% or operational cost per account exceeds 50 units.";

  const controlGroupDesign: ControlGroupDesign = {
    enabled: classification === "Experimental",
    controlSplitPct: 20,
    allocationMethod: classification === "Experimental" ? "randomized_hash" : "none",
    minimumDetectableEffectPp: Math.max(2.0, absDelta * 0.3),
    statisticalThreshold: 0.05,
  };

  const successCriteria = `Observed cohort churn reduction of at least ${(absDelta * 0.3).toFixed(1)} percentage points vs control group at p < 0.05.`;

  const now = new Date().toISOString();
  return {
    id: `act_${Date.now()}_${finding.cohort.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
    findingId: finding.id || (finding as any).findingId || `find_${finding.cohort.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
    datasetId,
    datasetVersionId: versionId,
    title,
    targetCohort: finding.cohort,
    eligiblePopulation: finding.population,
    actionClassification: classification,
    businessProblem,
    evidenceSummary,
    targetPopulationDefinition: `All active customer accounts classified under cohort '${finding.cohort}'.`,
    whyThisPopulation: `This cohort represents ${churnConc ? `${churnConc.toFixed(1)}% of total company churn` : "a statistically significant cohort"} and requires targeted management.`,
    interventionHypothesis: hypothesis,
    interventionDefinition,
    owner: "Customer Success & Retention Lead",
    timing: "90-Day Execution Window",
    executionPlan: "Phase 1 (Day 1-14): Cohort account audit & segment review; Phase 2 (Day 15-60): Active outreach & intervention touchpoints; Phase 3 (Day 61-90): Measure primary retention KPI vs control holdout.",
    primaryKpi,
    secondaryKpis,
    guardrails,
    controlGroupDesign,
    successCriteria,
    status: "READY",
    startedAt: null,
    completedAt: null,
    executionId: null,
    executionPackage: null,
    unitInterventionCost: null,
    annualCustomerValue: null,
    auditTrail: [
      {
        timestamp: now,
        action: "STAGED",
        user: "System / Decision Engine",
        details: `Staged from finding ${finding.id} with target cohort '${finding.cohort}'.`,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

