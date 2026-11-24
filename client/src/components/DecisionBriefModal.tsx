import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sparkles, Printer, FileText, CheckCircle2, AlertTriangle, ArrowRight, Target } from "lucide-react";

export function DecisionBriefModal({
  open,
  onOpenChange,
  brief,
  datasetName,
  rowCount,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brief: any;
  datasetName?: string;
  rowCount?: number;
}) {
  if (!brief) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto" style={{ background: "#ffffff", borderRadius: "14px", padding: "28px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "2px solid #0f172a", paddingBottom: "16px" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
              <span style={{ fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "4px", background: "#0f172a", color: "#ffffff", letterSpacing: "0.06em" }}>
                EXECUTIVE DECISION BRIEF
              </span>
              <span style={{ fontSize: "11px", color: "#64748b" }}>
                Active Dataset: <strong>{datasetName ?? "Portfolio Snapshot"}</strong> ({rowCount?.toLocaleString() ?? "—"} accounts)
              </span>
            </div>
            <h1 style={{ fontSize: "20px", fontWeight: 900, color: "#0f172a", margin: "4px 0 0" }}>
              Customer Intelligence & Decision Brief
            </h1>
            <p style={{ margin: "2px 0 0", fontSize: "11.5px", color: "#475569" }}>
              Executive intelligence for board & leadership review. Derived from empirical cohort testing without synthetic modeling.
            </p>
          </div>
          <button 
            className="control-button" 
            onClick={() => window.print()}
            style={{ display: "flex", alignItems: "center", gap: "6px" }}
          >
            <Printer style={{ width: 14, height: 14 }} />
            Print Brief
          </button>
        </div>

        <div style={{ display: "grid", gap: "20px", marginTop: "20px", fontSize: "12px", lineHeight: 1.5 }}>
          {/* Section 1: Headline State & Scale */}
          <div style={{ background: "#f8fafc", padding: "16px 18px", borderRadius: "10px", border: "1px solid #e2e8f0" }}>
            <span style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              1. Current Portfolio State & Concentration
            </span>
            <p style={{ margin: "6px 0 12px", fontSize: "13.5px", fontWeight: 700, color: "#0f172a" }}>
              {brief.summary.statusHeadline}
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "10px", borderTop: "1px solid #e2e8f0", paddingTop: "12px" }}>
              <div>
                <span style={{ fontSize: "10px", color: "#64748b" }}>Total Accounts</span>
                <strong style={{ fontSize: "14px", display: "block", color: "#0f172a" }}>
                  {brief.summary.totalCustomers?.toLocaleString() ?? "—"}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: "10px", color: "#64748b" }}>Observed Churn Rate</span>
                <strong style={{ fontSize: "14px", display: "block", color: "#dc2626" }}>
                  {brief.summary.churnRate !== null ? `${brief.summary.churnRate.toFixed(1)}%` : "—"}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: "10px", color: "#64748b" }}>Primary Concentration</span>
                <strong style={{ fontSize: "13px", display: "block", color: "#0f172a" }}>
                  {brief.summary.primaryProblemConcentration}
                </strong>
              </div>
              <div>
                <span style={{ fontSize: "10px", color: "#64748b" }}>Recorded Value Exposure</span>
                <strong style={{ fontSize: "14px", display: "block", color: "#0f172a" }}>
                  {brief.summary.chargesRecorded ? `${Math.round(brief.summary.chargesRecorded).toLocaleString("en-IN")} units` : "Unmapped"}
                </strong>
              </div>
            </div>
          </div>

          {/* Section 2: What Matters Most (Top 3 Findings) */}
          <div>
            <span style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              2. What Matters Most: Validated Findings
            </span>
            <div style={{ display: "grid", gap: "10px", marginTop: "8px" }}>
              {brief.findings.map((f: any, idx: number) => (
                <div key={idx} style={{ padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>
                      Rank #{f.rank}: {f.headline}
                    </strong>
                    <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "4px", background: f.relativeRisk >= 1.15 ? "#fee2e2" : "#e0e7ff", color: f.relativeRisk >= 1.15 ? "#dc2626" : "#4338ca", fontWeight: 800 }}>
                      {f.decisionState}
                    </span>
                  </div>
                  <p style={{ margin: "0 0 6px", fontSize: "11.5px", color: "#334155" }}>
                    {f.businessImplication}
                  </p>
                  <div style={{ fontSize: "10.5px", color: "#64748b", background: "#f8fafc", padding: "6px 8px", borderRadius: "4px" }}>
                    <strong>Evaluation: </strong>{f.ranking_rationale}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: Recommended Actions */}
          <div>
            <span style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              3. Recommended Management Decisions & Interventions
            </span>
            <div style={{ display: "grid", gap: "10px", marginTop: "8px" }}>
              {brief.recommendedActions.map((action: any, idx: number) => (
                <div key={idx} style={{ padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>
                      Action #{idx + 1}: {action.title}
                    </strong>
                    <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "4px", background: action.actionClassification === "Experimental" ? "#fef3c7" : "#e0f2fe", color: action.actionClassification === "Experimental" ? "#92400e" : "#0369a1", fontWeight: 800 }}>
                      {action.actionClassification}
                    </span>
                  </div>
                  <p style={{ margin: "2px 0 6px", fontSize: "11px", color: "#475569" }}>
                    <strong>Intervention Hypothesis: </strong>{action.interventionHypothesis}
                  </p>
                  <p style={{ margin: "0 0 4px", fontSize: "11px", color: "#0f172a" }}>
                    <strong>Implementation: </strong>{action.proposedAction}
                  </p>
                  <small style={{ fontSize: "10.5px", color: "#6246ea" }}>
                    <strong>Measurement: </strong>{action.measurementPlan?.primaryMetric ?? action.measurement} (Window: {action.measurementPlan?.evaluationWindow ?? "60-90 days"})
                  </small>
                </div>
              ))}
            </div>
          </div>

          {/* Section 4: What We Do NOT Know Yet */}
          <div>
            <span style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              4. Active Intelligence Boundaries & What Cannot Yet Be Concluded
            </span>
            <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
              {brief.knowledgeGaps.map((gap: any, idx: number) => (
                <div key={idx} style={{ padding: "10px 12px", borderRadius: "6px", background: "#fffbeb", border: "1px solid #fef3c7", fontSize: "11px" }}>
                  <strong style={{ color: "#92400e" }}>{gap.area}: </strong>
                  <span style={{ color: "#78350f" }}>{gap.businessImpact}</span>
                  <div style={{ marginTop: "4px", color: "#6246ea", fontWeight: 700 }}>
                    Unlock Requirement: {gap.actionToEnable}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
