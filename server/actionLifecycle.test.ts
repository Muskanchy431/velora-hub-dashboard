import { describe, expect, it } from "vitest";
import {
  canTransitionAction,
  VALID_ACTION_TRANSITIONS,
  type ActionEntity,
  type ActionLifecycleState,
} from "./canonicalDatasetSession";
import {
  deleteAction,
  getActionById,
  findActionByFindingOrCohort,
  listActions,
  saveAction,
  updateActionDetails,
  updateActionState,
  initializeActionQueue,
  getActionQueue,
  updateQueueItemStatus,
  recordQueueItemOutcomes,
  generateExecutionPackage,
  startActionExecution,
  completeActionExecution,
  evaluateActionResults,
} from "./db";

describe("Action Lifecycle State Machine & Decision Execution", () => {
  const testDatasetId = 99999;
  const testActionId = `act_test_${Date.now()}`;

  const baseAction: ActionEntity = {
    id: testActionId,
    findingId: "find_test_m2m",
    datasetId: testDatasetId,
    datasetVersionId: "v_1_test",
    title: "Test Retention Intervention: Month-to-Month Onboarding",
    targetCohort: "Month-to-month",
    eligiblePopulation: 3875,
    actionClassification: "Experimental",
    businessProblem: "Concentrated churn in month-to-month contracts.",
    evidenceSummary: "Observed churn 42.7% vs baseline 26.5% (Relative Risk 1.61x).",
    targetPopulationDefinition: "All active month-to-month customers.",
    whyThisPopulation: "Accounts for 55.8% of total company churn.",
    interventionHypothesis: "Offering onboarding review reduces 90-day churn by ≥ 5.0 pp.",
    interventionDefinition: "Proactive customer success onboarding for 80% treated accounts; 20% holdout.",
    owner: "Customer Retention Team",
    timing: "90-Day Execution Window",
    executionPlan: "Phase 1: Setup; Phase 2: Outreach; Phase 3: Evaluate holdout.",
    primaryKpi: "90-Day Account Retention Rate",
    secondaryKpis: ["CSAT", "Usage Frequency"],
    guardrails: "Maintain margin ≥ 65%.",
    controlGroupDesign: {
      enabled: true,
      controlSplitPct: 20,
      allocationMethod: "randomized_hash",
      minimumDetectableEffectPp: 3.5,
      statisticalThreshold: 0.05,
    },
    successCriteria: "Statistically significant retention lift ≥ 5.0 pp at p < 0.05.",
    status: "READY",
    startedAt: null,
    completedAt: null,
    executionId: null,
    executionPackage: null,
    unitInterventionCost: 15,
    annualCustomerValue: 800,
    auditTrail: [
      {
        timestamp: new Date().toISOString(),
        action: "STAGED",
        user: "Test Suite",
        details: "Initial test staging",
      }
    ],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  it("enforces canonical 8-state transition rules in VALID_ACTION_TRANSITIONS", () => {
    // READY transitions
    expect(canTransitionAction("READY", "SCHEDULED")).toBe(true);
    expect(canTransitionAction("READY", "RUNNING")).toBe(true);
    expect(canTransitionAction("READY", "DRAFT")).toBe(true);
    expect(canTransitionAction("READY", "STOPPED")).toBe(true);
    expect(canTransitionAction("READY", "BLOCKED")).toBe(true);
    expect(canTransitionAction("READY", "COMPLETED")).toBe(false);
    expect(canTransitionAction("READY", "EVALUATED")).toBe(false);

    // SCHEDULED transitions
    expect(canTransitionAction("SCHEDULED", "RUNNING")).toBe(true);
    expect(canTransitionAction("SCHEDULED", "READY")).toBe(true);
    expect(canTransitionAction("SCHEDULED", "STOPPED")).toBe(true);
    expect(canTransitionAction("SCHEDULED", "BLOCKED")).toBe(true);

    // RUNNING transitions
    expect(canTransitionAction("RUNNING", "COMPLETED")).toBe(true);
    expect(canTransitionAction("RUNNING", "STOPPED")).toBe(true);
    expect(canTransitionAction("RUNNING", "BLOCKED")).toBe(true);
    expect(canTransitionAction("RUNNING", "READY")).toBe(false);
    expect(canTransitionAction("RUNNING", "DRAFT")).toBe(false);

    // COMPLETED transitions
    expect(canTransitionAction("COMPLETED", "EVALUATED")).toBe(true);
    expect(canTransitionAction("COMPLETED", "RUNNING")).toBe(true);
    expect(canTransitionAction("COMPLETED", "READY")).toBe(false);

    // EVALUATED transitions
    expect(canTransitionAction("EVALUATED", "READY")).toBe(true);
    expect(canTransitionAction("EVALUATED", "STOPPED")).toBe(true);
    expect(canTransitionAction("EVALUATED", "RUNNING")).toBe(false);

    // STOPPED and BLOCKED transitions
    expect(canTransitionAction("STOPPED", "READY")).toBe(true);
    expect(canTransitionAction("STOPPED", "DRAFT")).toBe(true);
    expect(canTransitionAction("BLOCKED", "READY")).toBe(true);
  });

  it("saves, retrieves, and checks idempotency of action entities", async () => {
    await saveAction(baseAction);
    const retrieved = await getActionById(testActionId);
    expect(retrieved).not.toBeNull();
    expect(retrieved?.id).toBe(testActionId);
    expect(retrieved?.status).toBe("READY");

    // Test findActionByFindingOrCohort (Idempotency)
    const foundByFinding = await findActionByFindingOrCohort(testDatasetId, "find_test_m2m");
    expect(foundByFinding?.id).toBe(testActionId);

    const foundByCohort = await findActionByFindingOrCohort(testDatasetId, undefined, "Month-to-month");
    expect(foundByCohort?.id).toBe(testActionId);
  });

  it("initializes Customer Action Queue with deterministic treatment and control split", async () => {
    const mockCustomers = [
      { externalId: "CUST_001", name: "Alpha Corp", segment: "Month-to-month", revenue: "1200" },
      { externalId: "CUST_002", name: "Beta LLC", segment: "Month-to-month", revenue: "1500" },
      { externalId: "CUST_003", name: "Gamma Inc", segment: "Month-to-month", revenue: "900" },
      { externalId: "CUST_004", name: "Delta Co", segment: "Month-to-month", revenue: "2000" },
      { externalId: "CUST_005", name: "Epsilon Tech", segment: "Month-to-month", revenue: "850" },
    ];

    const queue = await initializeActionQueue(baseAction, mockCustomers);
    expect(queue.length).toBe(5);

    const queueData = await getActionQueue(testActionId);
    expect(queueData.totalCount).toBe(5);
    expect(queueData.treatmentCount + queueData.controlCount).toBe(5);
    expect(queueData.items[0].actionId).toBe(testActionId);
    expect(queueData.items[0].executionStatus).toBe("READY");
  });

  it("progresses through complete execution lifecycle: READY -> SCHEDULED -> RUNNING -> COMPLETED -> EVALUATED", async () => {
    // 1. Generate Execution Package -> Transitions to SCHEDULED
    const pkgAction = await generateExecutionPackage(testActionId, "Product Architect");
    expect(pkgAction.status).toBe("SCHEDULED");
    expect(pkgAction.executionPackage).not.toBeNull();
    expect(pkgAction.executionPackage?.instructions).toContain("Month-to-Month Onboarding");

    // 2. Start Execution -> Transitions to RUNNING and sets startedAt
    const running = await startActionExecution(testActionId, "Ops Lead");
    expect(running.status).toBe("RUNNING");
    expect(running.startedAt).toBeTruthy();
    expect(running.executionId).toBeTruthy();

    // 3. Update customer execution queue status (e.g. mark contacted)
    const updateRes = await updateQueueItemStatus(testActionId, ["CUST_001", "CUST_002"], "CONTACTED");
    expect(updateRes.updatedCount).toBe(2);

    const updatedQueue = await getActionQueue(testActionId);
    const contacted = updatedQueue.items.filter(i => i.executionStatus === "CONTACTED");
    expect(contacted.length).toBe(2);

    // 4. Conclude execution window -> Transitions to COMPLETED
    const completed = await completeActionExecution(testActionId, "Ops Lead");
    expect(completed.status).toBe("COMPLETED");
    expect(completed.completedAt).toBeTruthy();

    // 5. Record actual outcomes
    await recordQueueItemOutcomes(testActionId, [
      { customerId: "CUST_001", outcome: "RETAINED" },
      { customerId: "CUST_002", outcome: "RETAINED" },
      { customerId: "CUST_003", outcome: "CHURNED" },
    ]);

    // 6. Evaluate action results
    const evaluated = await evaluateActionResults(testActionId, {
      unitInterventionCost: 20,
      annualCustomerValue: 1000,
      manualLiftPp: 5.5,
    });

    expect(evaluated.status).toBe("EVALUATED");
    expect(evaluated.results).toBeDefined();
    expect(evaluated.results?.incrementalRetentionRate).toBe(5.5);
    expect(evaluated.results?.treatmentEffect).toBe(5.5);
    expect(evaluated.results?.grossEconomicValue).toBeGreaterThan(0);
    expect(evaluated.results?.conclusion).toContain("Recommend scaling");

    // Check Audit Trail
    const checkAudit = await getActionById(testActionId);
    expect(checkAudit?.auditTrail.length).toBeGreaterThanOrEqual(5);
    expect(checkAudit?.auditTrail.some(a => a.action === "EXECUTION_STARTED")).toBe(true);
    expect(checkAudit?.auditTrail.some(a => a.action === "OUTCOMES_EVALUATED")).toBe(true);
  });

  it("deletes an action and cleans up its customer queue", async () => {
    const deleted = await deleteAction(testActionId);
    expect(deleted).toBe(true);
    const check = await getActionById(testActionId);
    expect(check).toBeFalsy();
    const checkQueue = await getActionQueue(testActionId);
    expect(checkQueue.totalCount).toBe(0);
  });
});

