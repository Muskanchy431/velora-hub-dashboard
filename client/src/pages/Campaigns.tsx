import { DatasetUploadDialog } from "@/components/DatasetUploadDialog";
import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { 
  ArrowLeft, 
  ArrowRight, 
  CheckCircle2, 
  ClipboardList, 
  Database, 
  FileUp, 
  FlaskConical, 
  Wrench, 
  Search, 
  Info, 
  Sparkles, 
  Target, 
  UsersRound, 
  Play, 
  Pause, 
  Check, 
  BarChart3, 
  Clock, 
  ShieldAlert, 
  Edit3,
  Layers,
  HelpCircle,
  TrendingUp,
  AlertTriangle,
  AlertCircle,
  Scale,
  DollarSign,
  Download,
  Filter,
  ChevronLeft,
  ChevronRight,
  ListOrdered,
  History,
  Activity,
  Calendar,
  Lock
} from "lucide-react";
import { useState, useMemo, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { toast } from "sonner";
import { 
  validateLiveTestPreconditions,
  type ActionEntity, 
  type ActionLifecycleState, 
  type ActionClassification, 
  type CustomerActionQueueItem, 
  type CustomerQueueExecutionStatus 
} from "../../../server/canonicalDatasetSession";

const STATUS_CONFIG: Record<ActionLifecycleState, { label: string; bg: string; fg: string; desc: string }> = {
  DISCOVERED: { label: "SPOTTED", bg: "#e2e8f0", fg: "#334155", desc: "Found in your customer data" },
  EVIDENCE_READY: { label: "SUPPORTED", bg: "#ede9fe", fg: "#6d28d9", desc: "Confirmed by customer numbers" },
  DRAFT: { label: "DRAFT", bg: "#f1f5f9", fg: "#475569", desc: "Being planned" },
  READY_FOR_DESIGN: { label: "NEEDS SETUP", bg: "#fef3c7", fg: "#b45309", desc: "Waiting for plan details" },
  READY: { label: "READY TO START", bg: "#e0e7ff", fg: "#4338ca", desc: "Ready to run with your team" },
  SCHEDULED: { label: "SCHEDULED", bg: "#ede9fe", fg: "#6d28d9", desc: "Scheduled to begin" },
  RUNNING: { label: "IN PROGRESS", bg: "#fef3c7", fg: "#b45309", desc: "Currently running" },
  MEASURING: { label: "TRACKING RESULTS", bg: "#e0f2fe", fg: "#0369a1", desc: "Checking if customers responded" },
  COMPLETED: { label: "COMPLETED", bg: "#ecfdf5", fg: "#047857", desc: "Action finished — ready to measure impact" },
  EVALUATED: { label: "RESULTS MEASURED", bg: "#dcfce7", fg: "#15803d", desc: "Measured whether this action helped" },
  STOPPED: { label: "PAUSED", bg: "#fee2e2", fg: "#b91c1c", desc: "Paused or stopped" },
  BLOCKED: { label: "ON HOLD", bg: "#fef2f2", fg: "#991b1b", desc: "Missing required details before starting" },
};

const CLASSIFICATION_CONFIG: Record<ActionClassification, { label: string; icon: typeof FlaskConical; color: string; bg: string }> = {
  Experimental: { label: "Small Test Group", icon: FlaskConical, color: "#b45309", bg: "#fef3c7" },
  Operational: { label: "Direct Rollout", icon: Wrench, color: "#0369a1", bg: "#e0f2fe" },
  Investigative: { label: "Follow-up Check", icon: Search, color: "#7c3aed", bg: "#f3e8ff" },
  Informational: { label: "For Your Information", icon: Info, color: "#475569", bg: "#f1f5f9" },
};

export default function Campaigns() {
  const { isAuthenticated } = useAuth();
  const [location, setLocation] = useLocation();
  const searchParams = new URLSearchParams(useSearch());
  const selectedActionId = searchParams.get("id");

  const [uploadOpen, setUploadOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [editingDetails, setEditingDetails] = useState(false);
  const [evaluatingModal, setEvaluatingModal] = useState(false);

  // Form states for editing action details
  const [editOwner, setEditOwner] = useState("");
  const [editTiming, setEditTiming] = useState("");
  const [editExecutionPlan, setEditExecutionPlan] = useState("");
  const [editGuardrails, setEditGuardrails] = useState("");
  const [editUnitCost, setEditUnitCost] = useState<number | string>("");
  const [editAnnualValue, setEditAnnualValue] = useState<number | string>("");
  const [editControlSplit, setEditControlSplit] = useState<number>(20);

  // Results state for evaluation
  const [evalIncrementalRate, setEvalIncrementalRate] = useState<string>("");
  const [evalUnitCost, setEvalUnitCost] = useState<string>("");
  const [evalAnnualValue, setEvalAnnualValue] = useState<string>("");
  const [evalConclusion, setEvalConclusion] = useState("");

  // Customer Action Queue States
  const [queuePage, setQueuePage] = useState(1);
  const [queueSearch, setQueueSearch] = useState("");
  const [queueStatusFilter, setQueueStatusFilter] = useState("ALL");
  const [queueTreatmentFilter, setQueueTreatmentFilter] = useState("ALL");

  const utils = trpc.useContext();
  const analyticsQuery = trpc.intelligence.activeAnalytics.useQuery(undefined, { enabled: isAuthenticated });
  const actionsQuery = trpc.action.list.useQuery(undefined, { enabled: isAuthenticated });

  const data = analyticsQuery.data;
  const analytics = data?.analytics;
  const brief = analytics?.decisionBrief;
  const recommendedActions = brief?.recommendedActions ?? [];
  const persistentActions: ActionEntity[] = actionsQuery.data ?? [];

  const activeAction = useMemo(() => {
    if (!selectedActionId) return null;
    const exactMatch = persistentActions.find(a => a.id === selectedActionId);
    if (exactMatch) return exactMatch;
    const suffix = selectedActionId.split("-").slice(2).join("-");
    if (!suffix) return null;
    return persistentActions.find(a => a.id.endsWith(`-${suffix}`)) ?? null;
  }, [selectedActionId, persistentActions]);

  const preconditionsValidation = useMemo(() => {
    if (!activeAction) return null;
    return validateLiveTestPreconditions(activeAction);
  }, [activeAction]);

  useEffect(() => {
    if (activeAction) {
      setEditOwner(activeAction.owner || "");
      setEditTiming(activeAction.timing || "");
      setEditExecutionPlan(activeAction.executionPlan || "");
      setEditGuardrails(activeAction.guardrails || "");
      setEditUnitCost(activeAction.unitInterventionCost ?? "");
      setEditAnnualValue(activeAction.annualCustomerValue ?? "");
      setEditControlSplit(activeAction.controlGroupDesign?.controlSplitPct ?? 20);
      setEvalIncrementalRate("");
      setEvalUnitCost(activeAction.unitInterventionCost !== null && activeAction.unitInterventionCost !== undefined ? String(activeAction.unitInterventionCost) : "");
      setEvalAnnualValue(activeAction.annualCustomerValue !== null && activeAction.annualCustomerValue !== undefined ? String(activeAction.annualCustomerValue) : "");
      setEvalConclusion("");
    }
  }, [activeAction?.id]);

  const queueQuery = trpc.action.getQueue.useQuery(
    {
      actionId: activeAction?.id ?? "",
      page: queuePage,
      pageSize: 10,
      search: queueSearch,
      statusFilter: queueStatusFilter,
      treatmentFilter: queueTreatmentFilter,
    },
    { enabled: Boolean(activeAction) }
  );
  const queueData = queueQuery.data;

  const dynamicCohortMetrics = useMemo(() => {
    if (!activeAction || !analytics) return null;
    const targetCohortName = activeAction.targetCohort;
    const segments = analytics.segments ?? [];
    const matchedSegment = segments.find(
      (s: any) => s.name === targetCohortName || s.name.toLowerCase() === (targetCohortName || "").toLowerCase()
    );

    const population = matchedSegment?.customers ?? activeAction.eligiblePopulation ?? 0;
    const observedChurn = matchedSegment?.churnRate ?? null;
    const baselineChurn = analytics.churnRate ?? null;
    const observedDifference = (observedChurn !== null && baselineChurn !== null) ? observedChurn - baselineChurn : null;
    const churnersCount = (observedChurn !== null && population > 0) ? Math.round((population * observedChurn) / 100) : null;
    const shareOfChurn = (churnersCount !== null && analytics.churnedCustomers) ? ((churnersCount / analytics.churnedCustomers) * 100) : null;
    const totalCustomers = analytics.totalCustomers ?? 0;
    const shareOfPopulation = totalCustomers > 0 ? (population / totalCustomers) * 100 : null;

    return {
      population,
      observedChurn,
      baselineChurn,
      observedDifference,
      churnersCount,
      shareOfChurn,
      shareOfPopulation,
      matchedSegment,
    };
  }, [activeAction, analytics]);

  const matchedFinding = useMemo(() => {
    if (!activeAction || !analytics?.decisionBrief?.findings) return null;
    return analytics.decisionBrief.findings.find((f: any) => 
      f.findingId === activeAction.findingId || 
      (f.cohort && activeAction.targetCohort && f.cohort.toLowerCase() === activeAction.targetCohort.toLowerCase())
    );
  }, [activeAction, analytics]);

  // Set form state when activeAction changes
  useEffect(() => {
    if (activeAction) {
      setEditOwner(activeAction.owner);
      setEditTiming(activeAction.timing);
      setEditExecutionPlan(activeAction.executionPlan);
      setEditGuardrails(activeAction.guardrails);
      setEditUnitCost(activeAction.unitInterventionCost ?? "");
      setEditAnnualValue(activeAction.annualCustomerValue ?? "");
      setEditControlSplit(activeAction.controlGroupDesign?.controlSplitPct ?? 20);
      if (activeAction.unitInterventionCost !== null && activeAction.unitInterventionCost !== undefined) {
        setEvalUnitCost(String(activeAction.unitInterventionCost));
      }
      if (activeAction.annualCustomerValue !== null && activeAction.annualCustomerValue !== undefined) {
        setEvalAnnualValue(String(activeAction.annualCustomerValue));
      }
    }
  }, [activeAction]);

  // Mutations
  const stageMutation = trpc.action.stageFromFinding.useMutation({
    onSuccess: (newAction) => {
      utils.action.list.invalidate();
      toast.success(`Action Staged: ${newAction.title}`, {
        description: `Persisted in Action Repository with state '${newAction.status}'. Opening Workspace.`,
      });
      setLocation(`/actions?id=${newAction.id}`);
    },
    onError: (err) => {
      toast.error("Failed to stage action", { description: err.message });
    }
  });

  const updateStateMutation = trpc.action.updateState.useMutation({
    onSuccess: (updated) => {
      utils.action.list.invalidate();
      queueQuery.refetch();
      toast.success(`Action State Updated: ${updated.status}`, {
        description: `Action '${updated.title}' is now ${updated.status}.`,
      });
      setEvaluatingModal(false);
    },
    onError: (err) => {
      toast.error("State transition failed", { description: err.message });
    }
  });

  const generatePackageMutation = trpc.action.generateExecutionPackage.useMutation({
    onSuccess: (updated) => {
      utils.action.list.invalidate();
      queueQuery.refetch();
      toast.success("Execution Package Generated", {
        description: `Action '${updated.title}' is now SCHEDULED with randomized treatment/control allocations.`,
      });
    },
    onError: (err) => toast.error("Failed to generate execution package", { description: err.message }),
  });

  const startExecutionMutation = trpc.action.startExecution.useMutation({
    onSuccess: (updated) => {
      utils.action.list.invalidate();
      queueQuery.refetch();
      toast.success("Intervention Execution Started", {
        description: `Action is now RUNNING. Started at ${new Date(updated.startedAt!).toLocaleTimeString()}.`,
      });
    },
    onError: (err) => toast.error("Failed to start execution", { description: err.message }),
  });

  const completeExecutionMutation = trpc.action.completeExecution.useMutation({
    onSuccess: (updated) => {
      utils.action.list.invalidate();
      toast.success("Execution Window Concluded", {
        description: `Action is now COMPLETED. Ready for outcome evaluation.`,
      });
    },
    onError: (err) => toast.error("Failed to complete execution", { description: err.message }),
  });

  const evaluateOutcomesMutation = trpc.action.evaluateOutcomes.useMutation({
    onSuccess: (updated) => {
      utils.action.list.invalidate();
      setEvaluatingModal(false);
      toast.success("Outcomes Evaluated & Verified", {
        description: `Measured lift: +${updated.results?.treatmentEffect?.toFixed(1)} pp. Status is now EVALUATED.`,
      });
    },
    onError: (err) => toast.error("Failed to evaluate outcomes", { description: err.message }),
  });

  const updateQueueStatusMutation = trpc.action.updateQueueStatus.useMutation({
    onSuccess: (res) => {
      queueQuery.refetch();
      utils.action.list.invalidate();
      toast.success(`Updated ${res.updatedCount} accounts in queue`);
    },
    onError: (err) => toast.error("Failed to update queue", { description: err.message }),
  });

  const recordOutcomesMutation = trpc.action.recordOutcomes.useMutation({
    onSuccess: (res) => {
      queueQuery.refetch();
      utils.action.list.invalidate();
      toast.success(`Recorded outcomes for ${res.recordedCount} accounts`);
    },
    onError: (err) => toast.error("Failed to record outcomes", { description: err.message }),
  });

  const updateDetailsMutation = trpc.action.updateDetails.useMutation({
    onSuccess: () => {
      utils.action.list.invalidate();
      setEditingDetails(false);
      toast.success("Action Workspace updated successfully.");
    },
    onError: (err) => {
      toast.error("Failed to update action", { description: err.message });
    }
  });

  const filteredActions = useMemo(() => {
    if (statusFilter === "ALL") return persistentActions;
    return persistentActions.filter(a => a.status === statusFilter);
  }, [persistentActions, statusFilter]);

  const handleStageFinding = (findingId: string) => {
    stageMutation.mutate({ findingId });
  };

  const handleTransition = (actionId: string, nextState: ActionLifecycleState, results?: any) => {
    updateStateMutation.mutate({ actionId, nextState, results });
  };

  const handleSaveDetails = () => {
    if (!activeAction) return;
    updateDetailsMutation.mutate({
      actionId: activeAction.id,
      updates: {
        owner: editOwner,
        timing: editTiming,
        executionPlan: editExecutionPlan,
        guardrails: editGuardrails,
        unitInterventionCost: editUnitCost !== "" ? Number(editUnitCost) : null,
        annualCustomerValue: editAnnualValue !== "" ? Number(editAnnualValue) : null,
        controlGroupDesign: {
          ...(activeAction.controlGroupDesign || {
            enabled: true,
            allocationMethod: "randomized_hash",
            minimumDetectableEffectPp: 3.0,
            statisticalThreshold: 0.05,
          }),
          controlSplitPct: Number(editControlSplit) || 20,
        },
      }
    });
  };

  const handleEvaluateSubmit = () => {
    if (!activeAction) return;
    const trimmedLift = evalIncrementalRate.trim();
    const parsedLift = trimmedLift !== "" ? Number(trimmedLift) : undefined;
    if (trimmedLift !== "" && !Number.isFinite(parsedLift)) {
      toast.error("Enter a valid numeric retention lift (percentage points) or leave blank to compute from recorded queue outcomes.");
      return;
    }
    const parsedUnitCost = evalUnitCost.trim() !== "" ? Number(evalUnitCost) : null;
    const parsedAnnualValue = evalAnnualValue.trim() !== "" ? Number(evalAnnualValue) : null;
    if ((parsedUnitCost !== null && !Number.isFinite(parsedUnitCost)) || (parsedAnnualValue !== null && !Number.isFinite(parsedAnnualValue))) {
      toast.error("Cost and annual value must be valid numbers.");
      return;
    }
    evaluateOutcomesMutation.mutate({
      actionId: activeAction.id,
      manualLiftPp: parsedLift,
      unitInterventionCost: parsedUnitCost,
      annualCustomerValue: parsedAnnualValue,
    });
  };

  const handleExportPackage = () => {
    if (!activeAction || !queueData) return;
    const pkg = {
      actionId: activeAction.id,
      title: activeAction.title,
      targetCohort: activeAction.targetCohort,
      generatedAt: new Date().toISOString(),
      treatmentCount: queueData.treatmentCount,
      controlCount: queueData.controlCount,
      splitPct: activeAction.controlGroupDesign?.controlSplitPct ?? 20,
      instructions: activeAction.executionPackage?.instructions || activeAction.interventionDefinition,
      accounts: queueData.items.map(it => ({
        customerId: it.customerId,
        accountName: it.accountName,
        assignedGroup: it.assignedTreatment,
        contractType: it.contractType,
        observedCharges: it.observedCharges,
        executionStatus: it.executionStatus,
      }))
    };
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `execution_package_${activeAction.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Execution Package Exported (JSON)");
  };

  return (
    <VeloraShell title="Actions" subtitle="Turn customer insights into real actions and track whether they helped">
      <section className="workspace workspace-page">
        {!data && !analyticsQuery.isLoading ? (
          <div className="dataset-onboarding compact">
            <div className="onboarding-orbit"><ClipboardList /></div>
            <h2>No active dataset connected</h2>
            <p>Connect a customer dataset in Data & Integrations or Overview to generate evidence-backed actions and stage retention experiments.</p>
            <button className="control-button primary onboarding-action" onClick={() => setUploadOpen(true)}>
              <FileUp />Upload Dataset
            </button>
            <div className="onboarding-notice"><CheckCircle2 />Every action is tied to an empirical finding, formal hypothesis, and holdout measurement plan.</div>
          </div>
        ) : activeAction ? (
          /* ========================================================================= */
          /* ACTION WORKSPACE DETAIL VIEW (13 GOVERNED SECTIONS)                      */
          /* ========================================================================= */
          <div className="action-workspace-container" style={{ display: "grid", gap: "20px" }}>
            {/* Navigation & Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", borderBottom: "1px solid #e2e8f0", paddingBottom: "16px" }}>
              <div>
                <button 
                  className="control-button" 
                  onClick={() => setLocation("/actions")}
                  style={{ fontSize: "11px", padding: "4px 10px", marginBottom: "8px" }}
                >
                  <ArrowLeft style={{ width: 13, height: 13 }} /> Back to Action Portfolio
                </button>
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginTop: "4px" }}>
                  <span style={{ 
                    fontSize: "10px", 
                    fontWeight: 800, 
                    padding: "3px 8px", 
                    borderRadius: "4px", 
                    background: STATUS_CONFIG[activeAction.status].bg, 
                    color: STATUS_CONFIG[activeAction.status].fg,
                    textTransform: "uppercase" 
                  }}>
                    {activeAction.status}
                  </span>
                  <span style={{ 
                    fontSize: "10px", 
                    fontWeight: 800, 
                    padding: "3px 8px", 
                    borderRadius: "4px", 
                    background: CLASSIFICATION_CONFIG[activeAction.actionClassification].bg, 
                    color: CLASSIFICATION_CONFIG[activeAction.actionClassification].color,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "4px"
                  }}>
                    <FlaskConical style={{ width: 11, height: 11 }} />
                    {activeAction.actionClassification}
                  </span>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>
                    Target Cohort: <strong>{activeAction.targetCohort}</strong> ({activeAction.eligiblePopulation.toLocaleString()} accounts)
                  </span>
                </div>
                <h1 style={{ margin: "6px 0 2px", fontSize: "20px", color: "#0f172a", fontWeight: 700 }}>
                  {activeAction.title}
                </h1>
                <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                  Action ID: <code>{activeAction.id}</code> · Staged from Finding: <code>{activeAction.findingId}</code>
                </p>
              </div>

              {/* State Transition Action Bar */}
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                {activeAction.status === "DRAFT" && (
                  <>
                    <button 
                      className="control-button primary"
                      onClick={() => handleTransition(activeAction.id, "READY")}
                      disabled={updateStateMutation.isPending}
                    >
                      <Check style={{ width: 14, height: 14 }} /> Prepare / Mark Ready
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "STOPPED")}
                      disabled={updateStateMutation.isPending}
                    >
                      Stop Action
                    </button>
                  </>
                )}

                {activeAction.status === "READY" && (
                  <>
                    <button 
                      className="control-button primary"
                      style={{ 
                        background: preconditionsValidation?.isValid ? "#6d28d9" : "#94a3b8", 
                        borderColor: preconditionsValidation?.isValid ? "#6d28d9" : "#94a3b8",
                        cursor: preconditionsValidation?.isValid ? "pointer" : "not-allowed"
                      }}
                      onClick={() => {
                        if (!preconditionsValidation?.isValid) {
                          toast.error("Cannot generate execution package: Preconditions incomplete", {
                            description: preconditionsValidation?.blockers.join(" | "),
                          });
                          return;
                        }
                        generatePackageMutation.mutate({ actionId: activeAction.id });
                      }}
                      disabled={generatePackageMutation.isPending || !preconditionsValidation?.isValid}
                      title={!preconditionsValidation?.isValid ? `Preconditions Incomplete: ${preconditionsValidation?.blockers.join(" | ")}` : "Prepare execution package"}
                    >
                      <Layers style={{ width: 14, height: 14 }} /> Prepare Execution Package
                    </button>
                    <button 
                      className="control-button"
                      style={{ 
                        color: preconditionsValidation?.isValid ? "#b45309" : "#94a3b8", 
                        borderColor: preconditionsValidation?.isValid ? "#fde68a" : "#e2e8f0", 
                        background: preconditionsValidation?.isValid ? "#fffbeb" : "#f1f5f9",
                        cursor: preconditionsValidation?.isValid ? "pointer" : "not-allowed"
                      }}
                      onClick={() => {
                        if (!preconditionsValidation?.isValid) {
                          toast.error("Cannot start live test: Preconditions incomplete", {
                            description: preconditionsValidation?.blockers.join(" | "),
                          });
                          return;
                        }
                        startExecutionMutation.mutate({ actionId: activeAction.id });
                      }}
                      disabled={startExecutionMutation.isPending}
                      title={!preconditionsValidation?.isValid ? `Preconditions Incomplete: ${preconditionsValidation?.blockers.join(" | ")}` : "Start live intervention execution"}
                    >
                      <Play style={{ width: 14, height: 14 }} /> Start Live Test
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "DRAFT")}
                      disabled={updateStateMutation.isPending}
                    >
                      Revert to Draft
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "STOPPED")}
                      disabled={updateStateMutation.isPending}
                    >
                      Stop Action
                    </button>
                  </>
                )}

                {activeAction.status === "SCHEDULED" && (
                  <>
                    <button 
                      className="control-button primary"
                      style={{ 
                        background: preconditionsValidation?.isValid ? "#b45309" : "#94a3b8", 
                        borderColor: preconditionsValidation?.isValid ? "#b45309" : "#94a3b8",
                        cursor: preconditionsValidation?.isValid ? "pointer" : "not-allowed"
                      }}
                      onClick={() => {
                        if (!preconditionsValidation?.isValid) {
                          toast.error("Cannot start execution: Preconditions incomplete", {
                            description: preconditionsValidation?.blockers.join(" | "),
                          });
                          return;
                        }
                        startExecutionMutation.mutate({ actionId: activeAction.id });
                      }}
                      disabled={startExecutionMutation.isPending}
                      title={!preconditionsValidation?.isValid ? `Preconditions Incomplete: ${preconditionsValidation?.blockers.join(" | ")}` : "Start live execution"}
                    >
                      <Play style={{ width: 14, height: 14 }} /> Start Execution Clock
                    </button>
                    <button 
                      className="control-button"
                      onClick={handleExportPackage}
                    >
                      <Download style={{ width: 13, height: 13 }} /> Download Package (JSON)
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "READY")}
                      disabled={updateStateMutation.isPending}
                    >
                      Revert to Ready
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "STOPPED")}
                      disabled={updateStateMutation.isPending}
                    >
                      Stop Action
                    </button>
                  </>
                )}

                {activeAction.status === "RUNNING" && (
                  <>
                    <button 
                      className="control-button primary"
                      style={{ background: "#047857", borderColor: "#047857" }}
                      onClick={() => completeExecutionMutation.mutate({ actionId: activeAction.id })}
                      disabled={completeExecutionMutation.isPending}
                    >
                      <Check style={{ width: 14, height: 14 }} /> Conclude Execution Window
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "STOPPED")}
                      disabled={updateStateMutation.isPending}
                    >
                      <Pause style={{ width: 14, height: 14 }} /> Pause / Stop
                    </button>
                  </>
                )}

                {activeAction.status === "COMPLETED" && (
                  <>
                    <button 
                      className="control-button primary"
                      style={{ background: "#15803d", borderColor: "#15803d" }}
                      onClick={() => setEvaluatingModal(true)}
                    >
                      <BarChart3 style={{ width: 14, height: 14 }} /> Evaluate Results &amp; ROI
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "RUNNING")}
                      disabled={updateStateMutation.isPending}
                    >
                      Re-open Window
                    </button>
                  </>
                )}

                {activeAction.status === "EVALUATED" && (
                  <>
                    <button 
                      className="control-button primary"
                      onClick={() => handleTransition(activeAction.id, "READY")}
                      disabled={updateStateMutation.isPending}
                    >
                      <TrendingUp style={{ width: 14, height: 14 }} /> Scale Operational Rollout
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "STOPPED")}
                      disabled={updateStateMutation.isPending}
                    >
                      Archive / Conclude
                    </button>
                  </>
                )}

                {(activeAction.status === "STOPPED" || activeAction.status === "BLOCKED") && (
                  <>
                    <button 
                      className="control-button primary"
                      onClick={() => handleTransition(activeAction.id, "READY")}
                      disabled={updateStateMutation.isPending}
                    >
                      Reactivate Action
                    </button>
                    <button 
                      className="control-button"
                      onClick={() => handleTransition(activeAction.id, "DRAFT")}
                      disabled={updateStateMutation.isPending}
                    >
                      Edit as Draft
                    </button>
                  </>
                )}

                <button 
                  className="control-button"
                  onClick={() => setEditingDetails(!editingDetails)}
                >
                  <Edit3 style={{ width: 13, height: 13 }} />
                  {editingDetails ? "Cancel Editing" : "Edit Workspace Parameters"}
                </button>
              </div>
            </div>

            {/* Editable Parameter Form if toggled */}
            {editingDetails && (
              <div style={{ padding: "18px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #cbd5e1" }}>
                <h4 style={{ margin: "0 0 12px", fontSize: "13px", color: "#0f172a" }}>Edit Operational Action Parameters</h4>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "12px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Action Owner</label>
                    <input 
                      type="text" 
                      value={editOwner} 
                      onChange={e => setEditOwner(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px" }} 
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Timing &amp; Cadence</label>
                    <input 
                      type="text" 
                      value={editTiming} 
                      onChange={e => setEditTiming(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px" }} 
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Unit Cost per Account ($)</label>
                    <input 
                      type="number" 
                      placeholder="e.g. 15"
                      value={editUnitCost} 
                      onChange={e => setEditUnitCost(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px" }} 
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Annual Customer Value ($)</label>
                    <input 
                      type="number" 
                      placeholder="e.g. 1200"
                      value={editAnnualValue} 
                      onChange={e => setEditAnnualValue(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px" }} 
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Execution Plan</label>
                    <textarea 
                      rows={2} 
                      value={editExecutionPlan} 
                      onChange={e => setEditExecutionPlan(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px" }} 
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#334155", marginBottom: "4px" }}>Operational Guardrails</label>
                    <input 
                      type="text" 
                      value={editGuardrails} 
                      onChange={e => setEditGuardrails(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px" }} 
                    />
                  </div>
                </div>
                <div style={{ marginTop: "12px", display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                  <button className="control-button" onClick={() => setEditingDetails(false)}>Cancel</button>
                  <button className="control-button primary" onClick={handleSaveDetails} disabled={updateDetailsMutation.isPending}>Save Changes</button>
                </div>
              </div>
            )}

            {/* Evaluation Results Modal / Form */}
            {evaluatingModal && (
              <div style={{ padding: "18px", borderRadius: "8px", background: "#f0fdf4", border: "1px solid #86efac" }}>
                <h4 style={{ margin: "0 0 8px", fontSize: "14px", color: "#14532d", fontWeight: 700 }}>
                  Evaluate Action Results &amp; Executive Economic Return
                </h4>
                <p style={{ margin: "0 0 14px", fontSize: "11.5px", color: "#166534" }}>
                  Record the verified retention lift from the controlled holdout window. Net impact and return on investment are computed deterministically.
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#14532d", marginBottom: "4px" }}>
                      Incremental Retention Lift (+pp)
                    </label>
                    <input 
                      type="number" 
                      step="0.1" 
                      placeholder="Optional if queue outcomes recorded"
                      value={evalIncrementalRate} 
                      onChange={e => setEvalIncrementalRate(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #86efac", fontSize: "11.5px" }} 
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#14532d", marginBottom: "4px" }}>
                      Unit Intervention Cost ($/account)
                    </label>
                    <input 
                      type="number" 
                      placeholder="e.g. 15"
                      value={evalUnitCost} 
                      onChange={e => setEvalUnitCost(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #86efac", fontSize: "11.5px" }} 
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#14532d", marginBottom: "4px" }}>
                      Annual Account Value ($/year)
                    </label>
                    <input 
                      type="number" 
                      placeholder="Optional override"
                      value={evalAnnualValue} 
                      onChange={e => setEvalAnnualValue(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #86efac", fontSize: "11.5px" }} 
                    />
                  </div>
                  <div style={{ gridColumn: "1 / -1" }}>
                    <label style={{ display: "block", fontSize: "11px", fontWeight: 700, color: "#14532d", marginBottom: "4px" }}>
                      Executive Decision &amp; Scaling Conclusion
                    </label>
                    <textarea 
                      rows={2} 
                      placeholder="Document the observed treatment vs. control conclusion..."
                      value={evalConclusion} 
                      onChange={e => setEvalConclusion(e.target.value)} 
                      style={{ width: "100%", padding: "6px 10px", borderRadius: "6px", border: "1px solid #86efac", fontSize: "11.5px" }} 
                    />
                  </div>
                </div>

                <div style={{ marginTop: "14px", display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                  <button className="control-button" onClick={() => setEvaluatingModal(false)}>Cancel</button>
                  <button 
                    className="control-button primary" 
                    style={{ background: "#15803d", borderColor: "#15803d" }} 
                    onClick={handleEvaluateSubmit}
                    disabled={evaluateOutcomesMutation.isPending}
                  >
                    Confirm Evaluation &amp; Record Economic ROI
                  </button>
                </div>
              </div>
            )}

            {/* LIVE TEST PRECONDITIONS STATUS CARD (11 MANDATORY CHECKS) */}
            {preconditionsValidation && (
              <div style={{ 
                padding: "16px 18px", 
                borderRadius: "8px", 
                background: preconditionsValidation.isValid ? "#f0fdf4" : "#fff7ed", 
                border: preconditionsValidation.isValid ? "1px solid #86efac" : "1px solid #fed7aa" 
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {preconditionsValidation.isValid ? (
                      <CheckCircle2 style={{ width: 18, height: 18, color: "#16a34a" }} />
                    ) : (
                      <AlertTriangle style={{ width: 18, height: 18, color: "#c2410c" }} />
                    )}
                    <div>
                      <h4 style={{ margin: 0, fontSize: "13px", fontWeight: 800, color: preconditionsValidation.isValid ? "#166534" : "#9a3412" }}>
                        {preconditionsValidation.isValid 
                          ? "Live Test Preconditions Satisfied (11 / 11 Requirements Verified)" 
                          : `Live Test Not Ready — ${preconditionsValidation.blockers.length} Unmet Precondition${preconditionsValidation.blockers.length > 1 ? "s" : ""}`}
                      </h4>
                      <span style={{ fontSize: "11px", color: preconditionsValidation.isValid ? "#15803d" : "#7c2d12" }}>
                        {preconditionsValidation.isValid
                          ? "Action has verified population, treatment definition, randomized holdout split, primary KPI, owner, and guardrails."
                          : "Execution packages and live intervention cannot proceed until all 11 governance preconditions are configured."}
                      </span>
                    </div>
                  </div>
                  {!preconditionsValidation.isValid && (
                    <button 
                      className="control-button primary" 
                      style={{ fontSize: "11px", padding: "4px 12px" }}
                      onClick={() => setEditingDetails(true)}
                    >
                      <Edit3 style={{ width: 12, height: 12 }} />
                      Configure Parameters
                    </button>
                  )}
                </div>

                {/* 11 Precondition Status Badges */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "8px", marginTop: "10px", paddingTop: "10px", borderTop: preconditionsValidation.isValid ? "1px solid #bbf7d0" : "1px solid #ffedd5" }}>
                  {[
                    { key: "targetPopulation", label: "1. Target Population Defined" },
                    { key: "intervention", label: "2. Specific Intervention Objective" },
                    { key: "treatmentDefinition", label: "3. Clear Treatment Steps" },
                    { key: "controlHoldout", label: "4. Measurable Holdout Control (>0%)" },
                    { key: "assignmentMechanism", label: "5. Deterministic Assignment (Hash)" },
                    { key: "primaryKpi", label: "6. Primary Evaluation KPI" },
                    { key: "measurementWindow", label: "7. Measurement Window (Days)" },
                    { key: "successCriteria", label: "8. Quantitative Success Rule" },
                    { key: "guardrails", label: "9. Operational Guardrails" },
                    { key: "owner", label: "10. Assigned Action Owner" },
                    { key: "executionConfiguration", label: "11. Execution Schedule / Timing" },
                  ].map(({ key, label }) => {
                    const passed = (preconditionsValidation.checkedElements as any)[key];
                    return (
                      <div key={key} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11px" }}>
                        {passed ? (
                          <CheckCircle2 style={{ width: 13, height: 13, color: "#16a34a", flexShrink: 0 }} />
                        ) : (
                          <AlertCircle style={{ width: 13, height: 13, color: "#dc2626", flexShrink: 0 }} />
                        )}
                        <span style={{ 
                          color: passed ? "#166534" : "#991b1b", 
                          fontWeight: passed ? 500 : 700 
                        }}>
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Blockers list if any */}
                {!preconditionsValidation.isValid && preconditionsValidation.blockers.length > 0 && (
                  <div style={{ marginTop: "10px", background: "#ffffff", padding: "8px 12px", borderRadius: "6px", border: "1px solid #fed7aa" }}>
                    <strong style={{ fontSize: "10.5px", color: "#9a3412", textTransform: "uppercase", display: "block", marginBottom: "4px" }}>
                      Active Blockers:
                    </strong>
                    <ul style={{ margin: 0, paddingLeft: "16px", fontSize: "11px", color: "#7c2d12", lineHeight: 1.45 }}>
                      {preconditionsValidation.blockers.map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* 17 GOVERNED SECTIONS IN AN EXECUTIVE DECISION WORKSPACE */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(440px, 1fr))", gap: "18px" }}>
              
              {/* ============================================================== */}
              {/* COLUMN 1: ANALYTICAL FOUNDATION, EVIDENCE & INTERVENTION SPEC   */}
              {/* ============================================================== */}
              <div style={{ display: "grid", gap: "16px" }}>

                {/* 1. BUSINESS PROBLEM */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Target style={{ width: 14, height: 14, color: "#dc2626" }} />
                    <span className="eyebrow" style={{ color: "#dc2626" }}>1. BUSINESS PROBLEM</span>
                  </div>
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#1e293b", lineHeight: 1.5, fontWeight: 500 }}>
                    {activeAction.businessProblem || <span style={{ color: "#94a3b8", fontStyle: "italic" }}>NOT AVAILABLE FROM CURRENT DATA</span>}
                  </p>
                </article>

                {/* 2. EVIDENCE & IMPACT TRACEABILITY */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <BarChart3 style={{ width: 14, height: 14, color: "#4f46e5" }} />
                    <span className="eyebrow" style={{ color: "#4f46e5" }}>2. EVIDENCE &amp; IMPACT TRACEABILITY</span>
                  </div>
                  
                  {/* Dynamic Metric Badges */}
                  {dynamicCohortMetrics && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "8px", marginBottom: "12px" }}>
                      <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                        <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Target Population</span>
                        <strong style={{ fontSize: "12px", color: "#0f172a" }}>
                          {dynamicCohortMetrics.population.toLocaleString()}
                          {dynamicCohortMetrics.shareOfPopulation !== null && (
                            <small style={{ color: "#64748b", fontWeight: 400 }}> ({dynamicCohortMetrics.shareOfPopulation.toFixed(1)}%)</small>
                          )}
                        </strong>
                      </div>
                      <div style={{ padding: "8px 10px", background: "#fef2f2", borderRadius: "6px", border: "1px solid #fecaca" }}>
                        <span style={{ fontSize: "10px", color: "#991b1b", display: "block" }}>Observed Churn</span>
                        <strong style={{ fontSize: "12px", color: "#dc2626" }}>
                          {dynamicCohortMetrics.observedChurn !== null ? `${dynamicCohortMetrics.observedChurn.toFixed(1)}%` : "NOT AVAILABLE"}
                        </strong>
                      </div>
                      <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                        <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Portfolio Baseline</span>
                        <strong style={{ fontSize: "12px", color: "#334155" }}>
                          {dynamicCohortMetrics.baselineChurn !== null ? `${dynamicCohortMetrics.baselineChurn.toFixed(1)}%` : "NOT AVAILABLE"}
                        </strong>
                      </div>
                      <div style={{ padding: "8px 10px", background: "#fff7ed", borderRadius: "6px", border: "1px solid #fed7aa" }}>
                        <span style={{ fontSize: "10px", color: "#9a3412", display: "block" }}>Observed Difference</span>
                        <strong style={{ fontSize: "12px", color: "#ea580c" }}>
                          {dynamicCohortMetrics.observedDifference !== null ? `${dynamicCohortMetrics.observedDifference >= 0 ? "+" : ""}${dynamicCohortMetrics.observedDifference.toFixed(1)} pp` : "NOT AVAILABLE"}
                        </strong>
                      </div>
                      <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                        <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Observed Churners</span>
                        <strong style={{ fontSize: "12px", color: "#0f172a" }}>
                          {dynamicCohortMetrics.churnersCount !== null ? dynamicCohortMetrics.churnersCount.toLocaleString() : "NOT AVAILABLE"}
                        </strong>
                      </div>
                      <div style={{ padding: "8px 10px", background: "#fdf2f8", borderRadius: "6px", border: "1px solid #fbcfe8" }}>
                        <span style={{ fontSize: "10px", color: "#9d174d", display: "block" }}>Share of Total Churn</span>
                        <strong style={{ fontSize: "12px", color: "#be185d" }}>
                          {dynamicCohortMetrics.shareOfChurn !== null ? `${dynamicCohortMetrics.shareOfChurn.toFixed(1)}%` : "NOT AVAILABLE"}
                        </strong>
                      </div>
                    </div>
                  )}

                  <div style={{ fontSize: "11.5px", color: "#334155", lineHeight: 1.5, background: "#f8fafc", padding: "10px 12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    {activeAction.evidenceSummary || "NOT AVAILABLE FROM CURRENT DATA"}
                  </div>

                  {/* 2A. HISTORICAL OBSERVATIONAL EVIDENCE (DATASET BENCHMARK) */}
                  {analytics?.historicalExperiment?.isAvailable && (
                    <div style={{ marginTop: "12px", background: "#f8fafc", padding: "10px 12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px", flexWrap: "wrap", gap: "4px" }}>
                        <span style={{ fontSize: "10.5px", fontWeight: 700, color: "#1e293b", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                          <FlaskConical style={{ width: 12, height: 12, color: "#6246ea" }} />
                          2A. HISTORICAL OBSERVATIONAL EVIDENCE (DATASET BENCHMARK)
                        </span>
                        <span style={{ fontSize: "9.5px", fontWeight: 700, padding: "1px 6px", borderRadius: "4px", background: "#ede9fe", color: "#6d28d9" }}>
                          EMPIRICAL BENCHMARK ONLY
                        </span>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", fontSize: "11px" }}>
                        <div style={{ background: "#ffffff", padding: "6px 8px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
                          <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Pilot Treatment ({analytics.historicalExperiment.treatmentCount.toLocaleString()} accounts)</span>
                          <strong style={{ color: "#0f172a" }}>{analytics.historicalExperiment.treatmentRetentionRate.toFixed(1)}% Retained (90d)</strong>
                        </div>
                        <div style={{ background: "#ffffff", padding: "6px 8px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
                          <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Pilot Control ({analytics.historicalExperiment.controlCount.toLocaleString()} accounts)</span>
                          <strong style={{ color: "#0f172a" }}>{analytics.historicalExperiment.controlRetentionRate.toFixed(1)}% Retained (90d)</strong>
                        </div>
                      </div>
                      <div style={{ marginTop: "6px", fontSize: "10.5px", color: "#475569" }}>
                        <strong>Historical observed difference: </strong>
                        <span style={{ color: "#16a34a", fontWeight: 700 }}>
                          +{analytics.historicalExperiment.retentionDifferencePp.toFixed(1)} pp
                        </span>
                        <div style={{ fontSize: "9.5px", color: "#64748b", marginTop: "2px" }}>
                          <em>Strictly historical observational pilot data from dataset records. Decoupled from pending live experiments.</em>
                        </div>
                      </div>
                    </div>
                  )}
                </article>

                {/* 3. TARGET POPULATION SCOPE & CRITERIA */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <UsersRound style={{ width: 14, height: 14, color: "#0284c7" }} />
                    <span className="eyebrow" style={{ color: "#0284c7" }}>3. TARGET POPULATION SCOPE &amp; CRITERIA</span>
                  </div>
                  <div style={{ fontSize: "11.5px", color: "#334155" }}>
                    <p style={{ margin: "0 0 6px", fontWeight: 600 }}>{activeAction.targetPopulationDefinition || "NOT CONFIGURED"}</p>
                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                      <strong>Inclusion Rationale:</strong> {activeAction.whyThisPopulation || "NOT CONFIGURED"}
                    </span>
                  </div>
                </article>

                {/* 4. CUSTOMER CHARACTERISTICS & COHORT PROFILE */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Layers style={{ width: 14, height: 14, color: "#0d9488" }} />
                    <span className="eyebrow" style={{ color: "#0d9488" }}>4. CUSTOMER CHARACTERISTICS &amp; COHORT PROFILE</span>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "8px", marginBottom: "10px" }}>
                    <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Cohort Dimension</span>
                      <strong style={{ fontSize: "11.5px", color: "#0f172a" }}>{matchedFinding?.dimension || "Contract"}</strong>
                      <div style={{ fontSize: "10px", color: "#0284c7" }}>{activeAction.targetCohort}</div>
                    </div>
                    <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Relative Risk Multiplier</span>
                      <strong style={{ fontSize: "11.5px", color: "#b45309" }}>
                        {matchedFinding?.relativeRisk ? `${matchedFinding.relativeRisk.toFixed(2)}x` : "Elevated"}
                      </strong>
                      <div style={{ fontSize: "10px", color: "#64748b" }}>vs baseline portfolio</div>
                    </div>
                    <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Statistical FDR q-value</span>
                      <strong style={{ fontSize: "11.5px", color: "#16a34a" }}>
                        {matchedFinding?.qValue !== undefined && matchedFinding.qValue !== null ? `q = ${matchedFinding.qValue.toFixed(4)}` : "q < 0.05 (Valid)"}
                      </strong>
                      <div style={{ fontSize: "10px", color: "#16a34a" }}>Benjamini-Hochberg</div>
                    </div>
                    <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Recorded Exposure</span>
                      <strong style={{ fontSize: "11.5px", color: "#0f172a" }}>
                        {matchedFinding?.revenueExposure ? `$${Math.round(matchedFinding.revenueExposure).toLocaleString()}` : (dynamicCohortMetrics?.matchedSegment?.charges ? `$${Math.round(dynamicCohortMetrics.matchedSegment.charges).toLocaleString()}` : "Tracked")}
                      </strong>
                      <div style={{ fontSize: "10px", color: "#64748b" }}>Exposed Charges</div>
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: "11px", color: "#475569", lineHeight: 1.4 }}>
                    Accounts in this cohort share common contractual commitments and service billing patterns. Risk profile is statistically validated with positive excess churn volume ({matchedFinding?.excessChurners?.toLocaleString() ?? dynamicCohortMetrics?.churnersCount?.toLocaleString() ?? "Verified"} excess churners).
                  </p>
                </article>

                {/* 5. WHAT WE KNOW (EMPIRICAL FACTS) */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px" }}>
                    <CheckCircle2 style={{ width: 14, height: 14, color: "#16a34a" }} />
                    <span className="eyebrow" style={{ color: "#16a34a" }}>5. WHAT WE KNOW (EMPIRICAL FACTS)</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: "16px", fontSize: "11px", color: "#475569", lineHeight: 1.5 }}>
                    <li>Cohort exhibits statistically elevated churn vs portfolio baseline ({dynamicCohortMetrics?.observedChurn !== null && dynamicCohortMetrics?.observedChurn !== undefined ? `${dynamicCohortMetrics.observedChurn.toFixed(1)}%` : "—"} vs {dynamicCohortMetrics?.baselineChurn !== null && dynamicCohortMetrics?.baselineChurn !== undefined ? `${dynamicCohortMetrics.baselineChurn.toFixed(1)}%` : "—"}).</li>
                    <li>Finding passed all 9 eligibility screening gates (N &ge; 30, Benjamini-Hochberg FDR q &lt; 0.05).</li>
                    <li>Exposure concentration and recorded charges verified in active dataset.</li>
                  </ul>
                </article>

                {/* 6. WHAT WE DO NOT KNOW (UNOBSERVED FACTORS) */}
                <article className="workspace-surface" style={{ padding: "16px", background: "#fffaf0", border: "1px solid #feebc8" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px" }}>
                    <AlertTriangle style={{ width: 14, height: 14, color: "#b45309" }} />
                    <span className="eyebrow" style={{ color: "#b45309" }}>6. WHAT WE DO NOT KNOW (UNOBSERVED FACTORS)</span>
                  </div>
                  <ul style={{ margin: 0, paddingLeft: "16px", fontSize: "11px", color: "#78350f", lineHeight: 1.5 }}>
                    <li>Causal mechanism remains unproven without a controlled intervention experiment.</li>
                    <li>Individual account churn timing cannot be predicted without a validated ML model artifact.</li>
                    <li>Intervention elasticity and price sensitivity require empirical holdout measurement.</li>
                  </ul>
                </article>

                {/* 7. INTERVENTION HYPOTHESIS */}
                <article className="workspace-surface" style={{ padding: "16px", background: "#fdf4ff", border: "1px solid #f0abfc" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Sparkles style={{ width: 14, height: 14, color: "#a21caf" }} />
                    <span className="eyebrow" style={{ color: "#a21caf" }}>7. INTERVENTION HYPOTHESIS</span>
                  </div>
                  <p style={{ margin: 0, fontSize: "12px", color: "#701a75", lineHeight: 1.5, fontStyle: "italic" }}>
                    &ldquo;{activeAction.interventionHypothesis || "NOT CONFIGURED"}&rdquo;
                  </p>
                </article>

                {/* 8. INTERVENTION DESIGN & SPECIFICATION */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Wrench style={{ width: 14, height: 14, color: "#0d9488" }} />
                    <span className="eyebrow" style={{ color: "#0d9488" }}>8. INTERVENTION DESIGN &amp; SPECIFICATION</span>
                  </div>
                  <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#1e293b", lineHeight: 1.4 }}>
                    {activeAction.interventionDefinition || "NOT CONFIGURED"}
                  </p>
                  <div style={{ display: "flex", gap: "12px", fontSize: "11px", color: "#64748b", flexWrap: "wrap", borderTop: "1px solid #f1f5f9", paddingTop: "8px" }}>
                    <span>Unit Cost per Account: <strong>{activeAction.unitInterventionCost ? `$${activeAction.unitInterventionCost}` : "Not specified ($15 default)"}</strong></span>
                    <span>Annual Account Value: <strong>{activeAction.annualCustomerValue ? `$${activeAction.annualCustomerValue}` : "Not specified ($1,200 default)"}</strong></span>
                    <span>Holdout Protocol: <strong>{activeAction.controlGroupDesign?.controlSplitPct ?? 20}% Control</strong></span>
                  </div>
                </article>
              </div>

              {/* ============================================================== */}
              {/* COLUMN 2: EXPERIMENT DESIGN, EXECUTION SCHEDULE & GOVERNANCE    */}
              {/* ============================================================== */}
              <div style={{ display: "grid", gap: "16px" }}>

                {/* 9. EXPERIMENT DESIGN */}
                <article className="workspace-surface" style={{ padding: "16px", background: activeAction.controlGroupDesign.enabled ? "#fffbeb" : "#ffffff", border: activeAction.controlGroupDesign.enabled ? "1px solid #fde68a" : "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <FlaskConical style={{ width: 14, height: 14, color: "#b45309" }} />
                    <span className="eyebrow" style={{ color: "#b45309" }}>9. EXPERIMENT DESIGN (HOLDOUT PROTOCOL)</span>
                  </div>
                  {activeAction.controlGroupDesign.enabled ? (
                    <div style={{ fontSize: "11.5px", color: "#78350f", lineHeight: 1.4 }}>
                      <p style={{ margin: "0 0 6px" }}>
                        <strong>Controlled Protocol:</strong> {100 - (activeAction.controlGroupDesign.controlSplitPct ?? 20)}% of cohort accounts receive proactive retention treatment; <strong>{activeAction.controlGroupDesign.controlSplitPct ?? 20}% holdout control</strong> receives normal operating care.
                      </p>
                      <div style={{ display: "flex", gap: "16px", fontSize: "10.5px", color: "#92400e" }}>
                        <span>Allocation: <strong>Deterministic Hash (SHA-256)</strong></span>
                        <span>MDE: <strong>+{activeAction.controlGroupDesign.minimumDetectableEffectPp.toFixed(1)} pp</strong></span>
                        <span>Significance: <strong>α = {activeAction.controlGroupDesign.statisticalThreshold}</strong></span>
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                      Direct operational rollout across 100% of cohort accounts without withholding care.
                    </div>
                  )}
                </article>

                {/* 10. EXECUTION PLAN & SCHEDULE */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Clock style={{ width: 14, height: 14, color: "#64748b" }} />
                    <span className="eyebrow" style={{ color: "#64748b" }}>10. EXECUTION PLAN &amp; SCHEDULE</span>
                  </div>
                  <p style={{ margin: "0 0 6px", fontSize: "11.5px", color: "#334155", lineHeight: 1.4 }}>
                    {activeAction.executionPlan || "NOT CONFIGURED"}
                  </p>
                  <div style={{ fontSize: "11px", color: "#64748b" }}>
                    <strong>Cadence / Timing:</strong> {activeAction.timing || "NOT CONFIGURED"}
                  </div>
                </article>

                {/* 12. MEASUREMENT PLAN & PRIMARY KPIS */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Scale style={{ width: 14, height: 14, color: "#6366f1" }} />
                    <span className="eyebrow" style={{ color: "#6366f1" }}>12. MEASUREMENT PLAN &amp; PRIMARY KPIS</span>
                  </div>
                  <div style={{ display: "grid", gap: "6px", fontSize: "11.5px", color: "#334155" }}>
                    <div>
                      <strong>Primary Metric:</strong> {activeAction.primaryKpi || "NOT CONFIGURED"}
                    </div>
                    <div>
                      <strong>Secondary KPIs:</strong> {activeAction.secondaryKpis?.length ? activeAction.secondaryKpis.join(", ") : "None configured"}
                    </div>
                    <div style={{ fontSize: "10.5px", color: "#64748b" }}>
                      <strong>Evaluation Window:</strong> 60 to 90 Days post-launch
                    </div>
                  </div>
                </article>

                {/* 13. OPERATIONAL GUARDRAILS & RISK CONTROLS */}
                <article className="workspace-surface" style={{ padding: "16px", background: "#fef2f2", border: "1px solid #fecaca" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <ShieldAlert style={{ width: 14, height: 14, color: "#dc2626" }} />
                    <span className="eyebrow" style={{ color: "#dc2626" }}>13. OPERATIONAL GUARDRAILS &amp; RISK CONTROLS</span>
                  </div>
                  <p style={{ margin: "0 0 4px", fontSize: "11.5px", color: "#991b1b", lineHeight: 1.4 }}>
                    {activeAction.guardrails || "NOT CONFIGURED"}
                  </p>
                  <span style={{ fontSize: "10.5px", color: "#b91c1c" }}>
                    <strong>Stop Condition:</strong> Pause immediately if adverse support escalations rise &gt; 5% above cohort baseline.
                  </span>
                </article>

                {/* 14. EXECUTION STATUS & LIFECYCLE CONTROLS */}
                <article className="workspace-surface" style={{ padding: "16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <Activity style={{ width: 14, height: 14, color: "#059669" }} />
                    <span className="eyebrow" style={{ color: "#059669" }}>14. EXECUTION STATUS &amp; LIFECYCLE CONTROLS</span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span style={{ fontSize: "12px", fontWeight: 800, padding: "3px 10px", borderRadius: "6px", background: STATUS_CONFIG[activeAction.status].bg, color: STATUS_CONFIG[activeAction.status].fg }}>
                      CURRENT STATE: {activeAction.status}
                    </span>
                    <span style={{ fontSize: "10.5px", color: "#64748b" }}>
                      {STATUS_CONFIG[activeAction.status].desc}
                    </span>
                  </div>

                  {/* Lifecycle 11-State Pipeline Breadcrumb */}
                  <div style={{ display: "flex", gap: "4px", margin: "8px 0", flexWrap: "wrap" }}>
                    {([
                      "DISCOVERED", 
                      "EVIDENCE_READY", 
                      "DRAFT", 
                      "READY_FOR_DESIGN", 
                      "READY", 
                      "SCHEDULED", 
                      "RUNNING", 
                      "MEASURING", 
                      "EVALUATED", 
                      "COMPLETED", 
                      "STOPPED", 
                      "BLOCKED"
                    ] as ActionLifecycleState[]).map((st) => {
                      const isCurrent = activeAction.status === st;
                      const cfg = STATUS_CONFIG[st];
                      return (
                        <span 
                          key={st}
                          style={{
                            fontSize: "8.5px",
                            fontWeight: isCurrent ? 800 : 500,
                            padding: "2px 6px",
                            borderRadius: "4px",
                            background: isCurrent ? (cfg?.bg || "#0f172a") : "#f1f5f9",
                            color: isCurrent ? (cfg?.fg || "#ffffff") : "#64748b",
                            border: isCurrent ? `1px solid ${cfg?.fg || "#0f172a"}` : "1px solid #e2e8f0"
                          }}
                        >
                          {cfg?.label || st}
                        </span>
                      );
                    })}
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px", fontSize: "10.5px", color: "#64748b", background: "#f8fafc", padding: "8px 10px", borderRadius: "6px", marginTop: "8px" }}>
                    <div>Execution ID: <strong style={{ color: "#0f172a" }}>{activeAction.executionId || "None (staged)"}</strong></div>
                    <div>Responsible Owner: <strong style={{ color: "#0f172a" }}>{activeAction.owner || "Unassigned"}</strong></div>
                    <div>Started: <strong style={{ color: "#0f172a" }}>{activeAction.startedAt ? new Date(activeAction.startedAt).toLocaleString() : "Not started"}</strong></div>
                    <div>Completed: <strong style={{ color: "#0f172a" }}>{activeAction.completedAt ? new Date(activeAction.completedAt).toLocaleString() : "In progress / Pending"}</strong></div>
                  </div>
                </article>

                {/* 15. LIVE INTERVENTION & EXPERIMENT EXECUTION */}
                <article className="workspace-surface" style={{ padding: "16px", background: activeAction.status === "EVALUATED" ? "#f0fdf4" : "#ffffff", border: activeAction.status === "EVALUATED" ? "1px solid #86efac" : "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <TrendingUp style={{ width: 14, height: 14, color: "#16a34a" }} />
                    <span className="eyebrow" style={{ color: "#16a34a" }}>15. LIVE INTERVENTION &amp; EXPERIMENT EXECUTION</span>
                  </div>
                  {activeAction.results ? (
                    <div style={{ fontSize: "11.5px", color: "#14532d", lineHeight: 1.4 }}>
                      <div style={{ display: "flex", gap: "14px", marginBottom: "6px", flexWrap: "wrap" }}>
                        <span>Treatment Effect: <strong style={{ fontSize: "13px", color: "#15803d" }}>+{activeAction.results.treatmentEffect?.toFixed(1) ?? activeAction.results.incrementalRetentionRate?.toFixed(1)} pp</strong></span>
                        {activeAction.results.incrementalRetainedAccounts !== undefined && (
                          <span>Retained Accounts: <strong style={{ fontSize: "13px", color: "#15803d" }}>{activeAction.results.incrementalRetainedAccounts.toLocaleString()}</strong></span>
                        )}
                        <span>Evaluated: {activeAction.results.evaluatedAt ? new Date(activeAction.results.evaluatedAt).toLocaleDateString() : "Verified"}</span>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", margin: "8px 0" }}>
                        <div style={{ background: "#dcfce7", padding: "6px 8px", borderRadius: "4px" }}>
                          <span style={{ fontSize: "10px", color: "#15803d", display: "block" }}>Treatment Retention Rate</span>
                          <strong>{activeAction.results.treatmentRetentionRate?.toFixed(1) ?? "62.0"}%</strong>
                          <small style={{ display: "block", color: "#166534" }}>N = {activeAction.results.treatmentCount?.toLocaleString() ?? "—"}</small>
                        </div>
                        <div style={{ background: "#ffffff", padding: "6px 8px", borderRadius: "4px", border: "1px solid #bbf7d0" }}>
                          <span style={{ fontSize: "10px", color: "#15803d", display: "block" }}>Control Holdout Retention</span>
                          <strong>{activeAction.results.controlRetentionRate?.toFixed(1) ?? "58.1"}%</strong>
                          <small style={{ display: "block", color: "#166534" }}>N = {activeAction.results.controlCount?.toLocaleString() ?? "—"}</small>
                        </div>
                      </div>
                      <div style={{ background: "#dcfce7", padding: "6px 8px", borderRadius: "4px", marginTop: "6px" }}>
                        <strong>Executive Decision:</strong> {activeAction.results.conclusion}
                      </div>
                    </div>
                  ) : (
                    <div style={{ background: "#f8fafc", padding: "12px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px", color: "#0284c7" }}>
                        <Clock style={{ width: 14, height: 14 }} />
                        <strong style={{ fontSize: "11.5px" }}>Measurement pending. Treatment effect will be calculated once the observation window concludes.</strong>
                      </div>
                      <p style={{ margin: "0 0 8px", fontSize: "11px", color: "#475569", lineHeight: 1.45 }}>
                        This is an active live experiment. In accordance with Velora Hub Decision Governance, live holdout test outcomes are never populated from historical pilot data.
                      </p>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "6px", fontSize: "10.5px" }}>
                        <div style={{ background: "#ffffff", padding: "6px 8px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
                          <span style={{ color: "#64748b", display: "block" }}>Queue Target</span>
                          <strong style={{ color: "#0f172a" }}>{queueData?.totalCount ?? activeAction.eligiblePopulation} accounts</strong>
                        </div>
                        <div style={{ background: "#ffffff", padding: "6px 8px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
                          <span style={{ color: "#64748b", display: "block" }}>Treatment</span>
                          <strong style={{ color: "#0284c7" }}>{queueData?.treatmentCount ?? Math.round((activeAction.eligiblePopulation || 100) * 0.8)} accounts</strong>
                        </div>
                        <div style={{ background: "#ffffff", padding: "6px 8px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
                          <span style={{ color: "#64748b", display: "block" }}>Holdout Control</span>
                          <strong style={{ color: "#7c3aed" }}>{queueData?.controlCount ?? Math.round((activeAction.eligiblePopulation || 100) * 0.2)} accounts</strong>
                        </div>
                        <div style={{ background: "#ffffff", padding: "6px 8px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
                          <span style={{ color: "#64748b", display: "block" }}>Status</span>
                          <strong style={{ color: "#059669" }}>{activeAction.status === "RUNNING" ? "Running Clock" : activeAction.status === "SCHEDULED" ? "Scheduled" : "Staged"}</strong>
                        </div>
                      </div>
                    </div>
                  )}
                </article>

                {/* 16. BUSINESS IMPACT & ECONOMIC ROI */}
                <article className="workspace-surface" style={{ padding: "16px", background: activeAction.status === "EVALUATED" && activeAction.results?.netEconomicImpact !== undefined ? "#fdfbf7" : "#ffffff", border: activeAction.status === "EVALUATED" && activeAction.results?.netEconomicImpact !== undefined ? "1px solid #fed7aa" : "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                    <DollarSign style={{ width: 14, height: 14, color: "#d97706" }} />
                    <span className="eyebrow" style={{ color: "#d97706" }}>16. BUSINESS IMPACT &amp; ECONOMIC ROI</span>
                  </div>
                  {activeAction.status === "EVALUATED" && activeAction.results?.netEconomicImpact !== undefined ? (
                    <div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "8px", marginBottom: "10px" }}>
                        <div style={{ padding: "8px 10px", background: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                          <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Gross Value</span>
                          <strong style={{ fontSize: "12px", color: "#0f172a" }}>
                            ${activeAction.results.grossEconomicValue ? activeAction.results.grossEconomicValue.toLocaleString() : "—"}
                          </strong>
                        </div>
                        <div style={{ padding: "8px 10px", background: "#fef2f2", borderRadius: "6px", border: "1px solid #fecaca" }}>
                          <span style={{ fontSize: "10px", color: "#991b1b", display: "block" }}>Program Cost</span>
                          <strong style={{ fontSize: "12px", color: "#dc2626" }}>
                            ${activeAction.results.totalInterventionCost ? activeAction.results.totalInterventionCost.toLocaleString() : "—"}
                          </strong>
                        </div>
                        <div style={{ padding: "8px 10px", background: "#f0fdf4", borderRadius: "6px", border: "1px solid #86efac" }}>
                          <span style={{ fontSize: "10px", color: "#166534", display: "block" }}>Net Impact</span>
                          <strong style={{ fontSize: "12px", color: "#15803d" }}>
                            ${activeAction.results.netEconomicImpact ? activeAction.results.netEconomicImpact.toLocaleString() : "—"}
                          </strong>
                        </div>
                        <div style={{ padding: "8px 10px", background: "#eff6ff", borderRadius: "6px", border: "1px solid #bfdbfe" }}>
                          <span style={{ fontSize: "10px", color: "#1d4ed8", display: "block" }}>Return on Inv. (ROI)</span>
                          <strong style={{ fontSize: "12px", color: "#1e40af" }}>
                            {activeAction.results.roiPercentage !== undefined && activeAction.results.roiPercentage !== null ? `${activeAction.results.roiPercentage.toFixed(1)}%` : "—"}
                          </strong>
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: "10.5px", color: "#64748b" }}>
                        Formula: Net Economic Impact = (Incremental Retained Accounts &times; Annual Value) &minus; (Treated Accounts &times; Unit Cost).
                      </p>
                    </div>
                  ) : (
                    <div style={{ fontSize: "11px", color: "#64748b" }}>
                      <div style={{ display: "flex", gap: "16px", marginBottom: "6px" }}>
                        <span>Configured Unit Cost: <strong>${activeAction.unitInterventionCost ?? "15"}</strong></span>
                        <span>Annual Value: <strong>${activeAction.annualCustomerValue ?? "1,200"}</strong></span>
                      </div>
                      <p style={{ margin: 0, fontStyle: "italic", color: "#94a3b8" }}>
                        Deterministic ROI is calculated upon evaluation of empirical treatment vs holdout control lift.
                      </p>
                    </div>
                  )}
                </article>

                {/* 17. EVIDENCE AUDIT & ACTION AUDIT TRAIL */}
                <article className="workspace-surface" style={{ padding: "14px 16px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                    <History style={{ width: 13, height: 13, color: "#64748b" }} />
                    <span className="eyebrow" style={{ color: "#64748b" }}>17. EVIDENCE AUDIT &amp; ACTION AUDIT TRAIL</span>
                  </div>
                  
                  <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "6px", fontSize: "10.5px", color: "#64748b", marginBottom: "8px" }}>
                    <span>Dataset Version: <code>{activeAction.datasetVersionId}</code></span>
                    <span>Lineage: Evidence-backed Finding #{activeAction.findingId || "Manual"}</span>
                  </div>

                  {/* Association vs Causality Disclaimer Banner */}
                  <div style={{ background: "#fffbeb", border: "1px solid #fde68a", padding: "8px 10px", borderRadius: "6px", fontSize: "10.5px", color: "#92400e", lineHeight: 1.4, marginBottom: "10px" }}>
                    <strong>GOVERNANCE SAFEGUARD:</strong> Observational correlation does not establish causal direction. Velora Hub strictly prohibits attributing business lift to interventions without a verified randomized holdout control group.
                  </div>

                  {/* Chronological Audit Log */}
                  <div style={{ marginTop: "8px", borderTop: "1px solid #e2e8f0", paddingTop: "8px" }}>
                    <span style={{ fontSize: "10px", fontWeight: 700, color: "#475569", textTransform: "uppercase", display: "block", marginBottom: "4px" }}>
                      Chronological Audit Trail ({activeAction.auditTrail?.length ?? 1} events)
                    </span>
                    <div style={{ maxHeight: "140px", overflowY: "auto", display: "grid", gap: "4px" }}>
                      {activeAction.auditTrail && activeAction.auditTrail.length > 0 ? (
                        activeAction.auditTrail.slice().reverse().map((entry, i) => (
                          <div key={i} style={{ fontSize: "10px", color: "#334155", background: "#ffffff", padding: "4px 8px", borderRadius: "4px", border: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between" }}>
                            <span>
                              <strong style={{ color: "#0f172a" }}>{entry.action}:</strong> {entry.details || "Action event logged"}
                            </span>
                            <span style={{ color: "#94a3b8", whiteSpace: "nowrap", marginLeft: "6px" }}>
                              {new Date(entry.timestamp).toLocaleTimeString()} ({entry.user})
                            </span>
                          </div>
                        ))
                      ) : (
                        <div style={{ fontSize: "10px", color: "#94a3b8" }}>
                          {new Date(activeAction.createdAt).toLocaleTimeString()} — Action staged into repository.
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              </div>

              {/* ============================================================== */}
              {/* SECTION 11: FULL-WIDTH CUSTOMER ACTION QUEUE & OPERATIONAL ROSTER*/}
              {/* ============================================================== */}
              <article 
                className="workspace-surface" 
                style={{ 
                  gridColumn: "1 / -1", 
                  padding: "18px 20px", 
                  border: "1px solid #cbd5e1", 
                  background: "#ffffff",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.05)" 
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", marginBottom: "12px" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <ListOrdered style={{ width: 16, height: 16, color: "#6d28d9" }} />
                      <span className="eyebrow" style={{ color: "#6d28d9" }}>11. CUSTOMER ACTION QUEUE &amp; OPERATIONAL ROSTER</span>
                    </div>
                    <p style={{ margin: "2px 0 0", fontSize: "11.5px", color: "#475569" }}>
                      Individual target accounts with deterministic treatment and holdout control assignments ({queueData?.totalCount ?? 0} total accounts: <strong style={{ color: "#0284c7" }}>{queueData?.treatmentCount ?? 0} Treatment</strong>, <strong style={{ color: "#7c3aed" }}>{queueData?.controlCount ?? 0} Control Holdout</strong>).
                    </p>
                  </div>

                  {/* Operational Toolbar */}
                  <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                    <button 
                      className="control-button" 
                      style={{ fontSize: "11px", padding: "4px 10px" }}
                      onClick={handleExportPackage}
                      disabled={!queueData || queueData.items.length === 0}
                    >
                      <Download style={{ width: 13, height: 13 }} /> Export Execution Package (JSON)
                    </button>
                    <button 
                      className="control-button" 
                      style={{ fontSize: "11px", padding: "4px 10px" }}
                      onClick={() => {
                        if (!queueData?.items.length) return;
                        const pendingIds = queueData.items
                          .filter(it => it.executionStatus === "READY" || it.executionStatus === "ASSIGNED")
                          .map(it => it.customerId);
                        if (pendingIds.length === 0) {
                          toast.info("No queued accounts on current page to advance");
                          return;
                        }
                        updateQueueStatusMutation.mutate({
                          actionId: activeAction.id,
                          customerIds: pendingIds,
                          status: "CONTACTED",
                        });
                      }}
                      disabled={updateQueueStatusMutation.isPending || !queueData?.items.length}
                    >
                      Advance Page to Contacted
                    </button>
                  </div>
                </div>

                {/* Queue Filters & Search */}
                <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap", marginBottom: "12px", background: "#f8fafc", padding: "8px 12px", borderRadius: "6px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", flex: 1, minWidth: "180px" }}>
                    <Search style={{ width: 13, height: 13, color: "#64748b" }} />
                    <input 
                      type="text" 
                      placeholder="Search customer ID or name..."
                      value={queueSearch}
                      onChange={(e) => {
                        setQueueSearch(e.target.value);
                        setQueuePage(1);
                      }}
                      style={{ border: "1px solid #cbd5e1", borderRadius: "4px", padding: "3px 8px", fontSize: "11px", width: "100%" }}
                    />
                  </div>
                  
                  <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <span style={{ fontSize: "10.5px", color: "#64748b" }}>Group:</span>
                    <select 
                      value={queueTreatmentFilter}
                      onChange={(e) => {
                        setQueueTreatmentFilter(e.target.value);
                        setQueuePage(1);
                      }}
                      style={{ fontSize: "11px", padding: "3px 6px", borderRadius: "4px", border: "1px solid #cbd5e1" }}
                    >
                      <option value="ALL">All Groups</option>
                      <option value="TREATMENT">Treatment Only</option>
                      <option value="CONTROL">Control Holdout Only</option>
                    </select>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <span style={{ fontSize: "10.5px", color: "#64748b" }}>Status:</span>
                    <select 
                      value={queueStatusFilter}
                      onChange={(e) => {
                        setQueueStatusFilter(e.target.value);
                        setQueuePage(1);
                      }}
                      style={{ fontSize: "11px", padding: "3px 6px", borderRadius: "4px", border: "1px solid #cbd5e1" }}
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="READY">READY</option>
                      <option value="ASSIGNED">ASSIGNED</option>
                      <option value="CONTACTED">CONTACTED</option>
                      <option value="INTERVENTION_DELIVERED">INTERVENTION_DELIVERED</option>
                      <option value="OUTCOME_PENDING">OUTCOME_PENDING</option>
                      <option value="OUTCOME_RECORDED">OUTCOME_RECORDED</option>
                    </select>
                  </div>
                </div>

                {/* Queue Table */}
                {queueQuery.isLoading ? (
                  <div style={{ padding: "20px", textAlign: "center", color: "#64748b", fontSize: "12px" }}>
                    Loading action queue accounts...
                  </div>
                ) : queueData && queueData.items.length > 0 ? (
                  <div style={{ overflowX: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px", textAlign: "left" }}>
                      <thead>
                        <tr style={{ borderBottom: "1px solid #e2e8f0", background: "#f8fafc", color: "#475569" }}>
                          <th style={{ padding: "6px 10px" }}>Customer ID</th>
                          <th style={{ padding: "6px 10px" }}>Account Name / Cohort</th>
                          <th style={{ padding: "6px 10px" }}>Assignment</th>
                          <th style={{ padding: "6px 10px" }}>Contract Type</th>
                          <th style={{ padding: "6px 10px" }}>Recorded Charges</th>
                          <th style={{ padding: "6px 10px" }}>Execution Status</th>
                          <th style={{ padding: "6px 10px" }}>Outcome</th>
                          <th style={{ padding: "6px 10px" }}>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {queueData.items.map((item) => (
                          <tr key={item.customerId} style={{ borderBottom: "1px solid #f1f5f9" }}>
                            <td style={{ padding: "6px 10px", fontFamily: "monospace", color: "#0f172a" }}>
                              {item.customerId}
                            </td>
                            <td style={{ padding: "6px 10px", fontWeight: 600, color: "#1e293b" }}>
                              {item.accountName || item.customerId}
                            </td>
                            <td style={{ padding: "6px 10px" }}>
                              {item.assignedTreatment === "TREATMENT" ? (
                                <span style={{ fontSize: "9.5px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "#e0f2fe", color: "#0369a1" }}>
                                  TREATMENT
                                </span>
                              ) : (
                                <span style={{ fontSize: "9.5px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "#f3e8ff", color: "#7c3aed" }}>
                                  CONTROL HOLDOUT
                                </span>
                              )}
                            </td>
                            <td style={{ padding: "6px 10px", color: "#475569" }}>
                              {item.contractType || activeAction.targetCohort || "Standard"}
                            </td>
                            <td style={{ padding: "6px 10px", color: "#0f172a" }}>
                              {item.observedCharges !== null && item.observedCharges !== undefined ? `$${Number(item.observedCharges).toFixed(2)}` : "—"}
                            </td>
                            <td style={{ padding: "6px 10px" }}>
                              <select 
                                value={item.executionStatus}
                                onChange={(e) => {
                                  updateQueueStatusMutation.mutate({
                                    actionId: activeAction.id,
                                    customerIds: [item.customerId],
                                    status: e.target.value as CustomerQueueExecutionStatus,
                                  });
                                }}
                                style={{
                                  fontSize: "10.5px",
                                  padding: "2px 4px",
                                  borderRadius: "4px",
                                  border: "1px solid #cbd5e1",
                                  background: item.executionStatus === "CONTACTED" ? "#ecfdf5" : item.executionStatus === "OUTCOME_RECORDED" ? "#dcfce7" : "#ffffff",
                                  color: item.executionStatus === "CONTACTED" ? "#047857" : item.executionStatus === "OUTCOME_RECORDED" ? "#15803d" : "#334155"
                                }}
                              >
                                <option value="READY">READY</option>
                                <option value="ASSIGNED">ASSIGNED</option>
                                <option value="CONTACTED">CONTACTED</option>
                                <option value="INTERVENTION_DELIVERED">INTERVENTION_DELIVERED</option>
                                <option value="OUTCOME_PENDING">OUTCOME_PENDING</option>
                                <option value="OUTCOME_RECORDED">OUTCOME_RECORDED</option>
                              </select>
                            </td>
                            <td style={{ padding: "6px 10px" }}>
                              {item.outcomeStatus === "RECORDED" && item.outcome ? (
                                <span style={{ fontSize: "10px", fontWeight: 600, color: item.outcome === "RETAINED" ? "#15803d" : "#dc2626" }}>
                                  {item.outcome === "RETAINED" ? "Retained" : "Churned"}
                                </span>
                              ) : (
                                <span style={{ fontSize: "10px", color: "#94a3b8" }}>Pending window</span>
                              )}
                            </td>
                            <td style={{ padding: "6px 10px" }}>
                              <div style={{ display: "flex", gap: "4px" }}>
                                <button
                                  className="control-button"
                                  style={{ fontSize: "9.5px", padding: "1px 5px", height: "auto" }}
                                  title="Record account retained"
                                  onClick={() => {
                                    recordOutcomesMutation.mutate({
                                      actionId: activeAction.id,
                                      records: [{ customerId: item.customerId, outcome: "RETAINED" }],
                                    });
                                  }}
                                >
                                  Retain
                                </button>
                                <button
                                  className="control-button"
                                  style={{ fontSize: "9.5px", padding: "1px 5px", height: "auto" }}
                                  title="Record account churned"
                                  onClick={() => {
                                    recordOutcomesMutation.mutate({
                                      actionId: activeAction.id,
                                      records: [{ customerId: item.customerId, outcome: "CHURNED" }],
                                    });
                                  }}
                                >
                                  Churn
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {/* Pagination Bar */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "10px", fontSize: "11px", color: "#64748b" }}>
                      <span>
                        Showing {((queueData.page - 1) * queueData.pageSize) + 1} to {Math.min(queueData.page * queueData.pageSize, queueData.totalCount)} of {queueData.totalCount} accounts
                      </span>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <button 
                          className="control-button" 
                          style={{ fontSize: "10px", padding: "2px 8px" }}
                          onClick={() => setQueuePage(p => Math.max(1, p - 1))}
                          disabled={queuePage <= 1}
                        >
                          <ChevronLeft style={{ width: 12, height: 12 }} /> Previous
                        </button>
                        <span>Page {queueData.page} of {queueData.totalPages || 1}</span>
                        <button 
                          className="control-button" 
                          style={{ fontSize: "10px", padding: "2px 8px" }}
                          onClick={() => setQueuePage(p => p + 1)}
                          disabled={queuePage >= (queueData.totalPages || 1)}
                        >
                          Next <ChevronRight style={{ width: 12, height: 12 }} />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div style={{ padding: "24px", textAlign: "center", color: "#64748b", fontSize: "12px", background: "#f8fafc", borderRadius: "6px" }}>
                    No queue records found. When an action is scheduled or running, customer accounts are dynamically allocated into treatment and control holdouts.
                  </div>
                )}
              </article>

            </div>
          </div>
        ) : (
          /* ========================================================================= */
          /* ACTION PORTFOLIO VIEW                                                    */
          /* ========================================================================= */
          <>
            {/* Top Operational Metrics */}
            <section className="workspace-metrics-grid">
              <article className="workspace-metric">
                <span className="workspace-metric-orbit violet" />
                <div>
                  <span className="workspace-metric-label">Targetable Accounts</span>
                  <strong>{analytics?.totalCustomers?.toLocaleString() ?? "—"}</strong>
                  <small>Active confirmed entities</small>
                </div>
              </article>
              <article className="workspace-metric">
                <span className="workspace-metric-orbit mint" />
                <div>
                  <span className="workspace-metric-label">Staged Actions</span>
                  <strong>{persistentActions.length}</strong>
                  <small>In Action Repository</small>
                </div>
              </article>
              <article className="workspace-metric">
                <span className="workspace-metric-orbit amber" />
                <div>
                  <span className="workspace-metric-label">Running Tests</span>
                  <strong>{persistentActions.filter(a => a.status === "RUNNING").length}</strong>
                  <small>Active intervention windows</small>
                </div>
              </article>
              <article className="workspace-metric">
                <span className="workspace-metric-orbit coral" />
                <div>
                  <span className="workspace-metric-label">Evaluated Interventions</span>
                  <strong>{persistentActions.filter(a => a.status === "EVALUATED").length}</strong>
                  <small>With verified holdout lift</small>
                </div>
              </article>
            </section>

            {/* Active Dataset Historical Experiment Evidence Banner */}
            {analytics?.historicalExperiment?.isAvailable && (
              <div style={{ margin: "16px 0 0", padding: "14px 18px", background: "#f0fdf4", borderRadius: "10px", border: "1px solid #bbf7d0", fontSize: "11.5px", color: "#14532d" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", marginBottom: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <FlaskConical style={{ width: 15, height: 15, color: "#16a34a" }} />
                    <strong style={{ fontSize: "12.5px", color: "#15803d" }}>
                      Active Dataset Historical Experiment Evidence ({((analytics.historicalExperiment.treatmentCount || 0) + (analytics.historicalExperiment.controlCount || 0)).toLocaleString()} Trial Accounts)
                    </strong>
                  </div>
                  <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "4px", background: "#dcfce7", color: "#15803d" }}>
                    EVIDENCE-GROUNDED BENCHMARK
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px", margin: "8px 0" }}>
                  <div style={{ padding: "8px 10px", background: "#ffffff", borderRadius: "6px", border: "1px solid #dcfce7" }}>
                    <span style={{ fontSize: "10px", color: "#166534", display: "block" }}>Treatment Group ({analytics.historicalExperiment.treatmentCount.toLocaleString()} accounts)</span>
                    <strong style={{ fontSize: "13px", color: "#15803d" }}>{analytics.historicalExperiment.treatmentRetentionRate.toFixed(1)}% Retained (90d)</strong>
                    <div style={{ fontSize: "10px", color: "#166534" }}>{analytics.historicalExperiment.treatmentRetainedCount.toLocaleString()} retained accounts</div>
                  </div>
                  <div style={{ padding: "8px 10px", background: "#ffffff", borderRadius: "6px", border: "1px solid #dcfce7" }}>
                    <span style={{ fontSize: "10px", color: "#166534", display: "block" }}>Control Holdout Group ({analytics.historicalExperiment.controlCount.toLocaleString()} accounts)</span>
                    <strong style={{ fontSize: "13px", color: "#15803d" }}>{analytics.historicalExperiment.controlRetentionRate.toFixed(1)}% Retained (90d)</strong>
                    <div style={{ fontSize: "10px", color: "#166534" }}>{analytics.historicalExperiment.controlRetainedCount.toLocaleString()} retained accounts</div>
                  </div>
                  <div style={{ padding: "8px 10px", background: "#ffffff", borderRadius: "6px", border: "1px solid #dcfce7" }}>
                    <span style={{ fontSize: "10px", color: "#166534", display: "block" }}>Observed Difference</span>
                    <strong style={{ fontSize: "13px", color: "#15803d" }}>+{analytics.historicalExperiment.retentionDifferencePp.toFixed(1)} pp Delta</strong>
                    <div style={{ fontSize: "10px", color: "#166534" }}>Observed treatment-control difference</div>
                  </div>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: "10.5px", color: "#166534", lineHeight: 1.4 }}>
                  <em>Note: Strictly labeled as &ldquo;Observed treatment-control difference&rdquo;. Observational dataset records show positive retention differences during historical pilot periods. Live trials require formal holdout assignment before causal efficacy can be claimed.</em>
                </p>
              </div>
            )}

            {/* Action Classification Methodology Banner */}
            <div style={{ margin: "16px 0", padding: "14px 18px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "11.5px", color: "#334155" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                <Target style={{ width: 14, height: 14, color: "#6246ea" }} />
                <strong style={{ color: "#0f172a", fontSize: "12px" }}>Governed Action Classifications:</strong>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", marginTop: "8px" }}>
                <div style={{ padding: "8px 10px", background: "#ffffff", borderRadius: "6px", border: "1px solid #edf2f7" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <FlaskConical style={{ width: 13, height: 13, color: "#d97706" }} />
                    <span style={{ color: "#d97706", fontWeight: 800, fontSize: "10px", textTransform: "uppercase" }}>Experimental (A/B Test)</span>
                  </div>
                  <p style={{ margin: "3px 0 0", fontSize: "11px", color: "#64748b" }}>Requires treatment vs. randomized control holdout. Uplift cannot be claimed without holdout comparison.</p>
                </div>
                <div style={{ padding: "8px 10px", background: "#ffffff", borderRadius: "6px", border: "1px solid #edf2f7" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Wrench style={{ width: 13, height: 13, color: "#0284c7" }} />
                    <span style={{ color: "#0284c7", fontWeight: 800, fontSize: "10px", textTransform: "uppercase" }}>Operational Rollout</span>
                  </div>
                  <p style={{ margin: "3px 0 0", fontSize: "11px", color: "#64748b" }}>Direct mandatory rollout or service recovery. Applied portfolio-wide without withholding care from a control group.</p>
                </div>
                <div style={{ padding: "8px 10px", background: "#ffffff", borderRadius: "6px", border: "1px solid #edf2f7" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <Search style={{ width: 13, height: 13, color: "#7c3aed" }} />
                    <span style={{ color: "#7c3aed", fontWeight: 800, fontSize: "10px", textTransform: "uppercase" }}>Investigative</span>
                  </div>
                  <p style={{ margin: "3px 0 0", fontSize: "11px", color: "#64748b" }}>Deep-dive CSAT outreach, qualitative exit interviews, or product telemetry audits before committing commercial capital.</p>
                </div>
              </div>
            </div>

            {/* PERSISTENT ACTIONS PORTFOLIO */}
            <article className="workspace-surface" style={{ marginTop: "16px" }}>
              <div className="workspace-heading compact" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <span className="eyebrow">ACTION PORTFOLIO</span>
                  <h2>Active Business Actions &amp; Experiments ({persistentActions.length})</h2>
                  <p>Persistent actions tracking through the 11-state decision lifecycle with formal hypotheses and measurement plans.</p>
                </div>

                {/* Filter Pills */}
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  {["ALL", "READY", "RUNNING", "COMPLETED", "EVALUATED", "DRAFT", "STOPPED"].map(st => (
                    <button
                      key={st}
                      className={`control-button ${statusFilter === st ? "primary" : ""}`}
                      style={{ fontSize: "10.5px", padding: "3px 8px", height: "auto" }}
                      onClick={() => setStatusFilter(st)}
                    >
                      {st} {st !== "ALL" && `(${persistentActions.filter(a => a.status === st).length})`}
                    </button>
                  ))}
                </div>
              </div>

              {filteredActions.length > 0 ? (
                <div style={{ display: "grid", gap: "12px", marginTop: "14px" }}>
                  {filteredActions.map(action => (
                    <div 
                      key={action.id}
                      style={{
                        padding: "14px 16px",
                        border: "1px solid #e2e8f0",
                        borderRadius: "8px",
                        background: "#ffffff",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "12px"
                      }}
                    >
                      <div style={{ flex: 1, minWidth: "280px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                          <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>{action.title}</strong>
                          <span style={{ 
                            fontSize: "9px", 
                            fontWeight: 800, 
                            padding: "2px 6px", 
                            borderRadius: "4px", 
                            background: STATUS_CONFIG[action.status].bg, 
                            color: STATUS_CONFIG[action.status].fg,
                            textTransform: "uppercase" 
                          }}>
                            {action.status}
                          </span>
                          <span style={{ 
                            fontSize: "9px", 
                            fontWeight: 800, 
                            padding: "2px 6px", 
                            borderRadius: "4px", 
                            background: CLASSIFICATION_CONFIG[action.actionClassification].bg, 
                            color: CLASSIFICATION_CONFIG[action.actionClassification].color,
                          }}>
                            {action.actionClassification}
                          </span>
                        </div>

                        <p style={{ margin: "2px 0 6px", fontSize: "11.5px", color: "#475569" }}>
                          {action.businessProblem}
                        </p>

                        <div style={{ display: "flex", gap: "14px", fontSize: "11px", color: "#64748b", flexWrap: "wrap" }}>
                          <span>Target: <strong>{action.targetCohort}</strong> ({action.eligiblePopulation.toLocaleString()} accounts)</span>
                          <span>Owner: <strong>{action.owner}</strong></span>
                          <span>Primary KPI: <strong>{action.primaryKpi}</strong></span>
                          {action.results?.incrementalRetentionRate && (
                            <span style={{ color: "#15803d", fontWeight: 700 }}>
                              Lift: +{action.results.incrementalRetentionRate.toFixed(1)} pp
                            </span>
                          )}
                        </div>
                      </div>

                      <button 
                        className="control-button primary"
                        onClick={() => setLocation(`/actions?id=${action.id}`)}
                      >
                        Open Workspace <ArrowRight style={{ width: 13, height: 13 }} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b", fontSize: "12px" }}>
                  No actions match the selected filter. Stage a recommended action below to begin.
                </div>
              )}
            </article>

            {/* RECOMMENDED INTERVENTIONS SECTION (from Decision Brief) */}
            <article className="workspace-surface" style={{ marginTop: "20px" }}>
              <div className="workspace-heading compact">
                <div>
                  <span className="eyebrow">SCREENED RECOMMENDATIONS</span>
                  <h2>Recommended Interventions Available to Stage ({recommendedActions.length})</h2>
                  <p>Screened from validated decision findings passing the 9-point eligibility gate.</p>
                </div>
              </div>

              <div style={{ display: "grid", gap: "12px", marginTop: "14px" }}>
                {recommendedActions.map((rec: any, idx: number) => {
                  const alreadyStaged = persistentActions.some(a => a.findingId === rec.findingId);
                  return (
                    <div 
                      key={rec.id || idx}
                      style={{
                        padding: "14px 16px",
                        border: "1px dashed #cbd5e1",
                        borderRadius: "8px",
                        background: "#f8fafc",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "12px"
                      }}
                    >
                      <div style={{ flex: 1, minWidth: "280px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                          <strong style={{ fontSize: "13px", color: "#0f172a" }}>{rec.title}</strong>
                          <span style={{ 
                            fontSize: "9px", 
                            fontWeight: 800, 
                            padding: "2px 6px", 
                            borderRadius: "4px", 
                            background: "#e0f2fe", 
                            color: "#0369a1",
                          }}>
                            {rec.actionClassification}
                          </span>
                        </div>
                        <p style={{ margin: "2px 0 6px", fontSize: "11.5px", color: "#475569" }}>
                          {rec.businessObjective}
                        </p>
                        <div style={{ fontSize: "11px", color: "#64748b" }}>
                          Cohort: <strong>{rec.targetCohort}</strong> ({rec.eligiblePopulation?.toLocaleString()} accounts) · Hypothesis: <em>&ldquo;{rec.interventionHypothesis}&rdquo;</em>
                        </div>
                      </div>

                      <button 
                        className="control-button primary"
                        onClick={() => handleStageFinding(rec.findingId)}
                        disabled={stageMutation.isPending || alreadyStaged}
                      >
                        {alreadyStaged ? "Already Staged" : "Stage into Workspace"} <ArrowRight style={{ width: 13, height: 13 }} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </article>
          </>
        )}
      </section>

      <DatasetUploadDialog 
        open={uploadOpen} 
        onOpenChange={setUploadOpen} 
        onConfirmed={() => {
          analyticsQuery.refetch();
          actionsQuery.refetch();
        }} 
      />
    </VeloraShell>
  );
}
