import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  Database,
  FileCheck2,
  Info,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

function formatCount(val: number | null | undefined): string {
  if (val === null || val === undefined) return "—";
  return val.toLocaleString("en-US");
}

function formatPercent(val: number | null | undefined): string {
  if (val === null || val === undefined) return "—";
  return `${val.toFixed(1)}%`;
}

export default function Predictions() {
  const { isAuthenticated } = useAuth();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [riskBand, setRiskBand] = useState<string>("ALL");
  const [govFilter, setGovFilter] = useState<"ALL" | "APPROVED" | "REJECTED">("ALL");

  const utils = trpc.useContext();
  const modelStatusQuery = trpc.model.status.useQuery(undefined, { enabled: isAuthenticated });
  const predictionsQuery = trpc.model.predictions.useQuery({
    page,
    pageSize,
    search: search.trim() ? search.trim() : undefined,
    riskBand: riskBand !== "ALL" ? riskBand : undefined,
  }, {
    enabled: isAuthenticated && Boolean(modelStatusQuery.data?.isTrained),
  });

  const trainMutation = trpc.model.train.useMutation({
    onSuccess: (res) => {
      utils.model.status.invalidate();
      utils.model.predictions.invalidate();
      toast.success("Baseline Model Trained & Evaluated", {
        description: `ROC-AUC: ${res.artifact.evaluationMetrics.rocAuc.toFixed(3)} · Tested on ${res.artifact.testRowCount.toLocaleString()} held-out accounts.`,
      });
    },
    onError: (err) => {
      toast.error("Training failed", { description: err.message });
    }
  });

  const status = modelStatusQuery.data;
  const isTrained = status?.isTrained ?? false;
  const artifact = status?.artifact;
  const evalMetrics = artifact?.evaluationMetrics;

  const predictions = predictionsQuery.data?.predictions ?? [];
  const totalCount = predictionsQuery.data?.totalCount ?? 0;
  const totalPages = predictionsQuery.data?.totalPages ?? 1;

  return (
    <VeloraShell title="Predictions & Machine Learning" subtitle="Certified Model-Readiness & Probabilistic Customer Scoring">
      <section className="workspace" aria-label="Machine learning predictions workspace">
        {/* Governance Banner */}
        {(() => {
          const isCertified = isTrained && artifact?.certificationStatus === "CERTIFIED";
          const isInvalidated = isTrained && artifact?.certificationStatus === "INVALIDATED";

          return (
            <div style={{
              padding: "16px 20px",
              borderRadius: "10px",
              background: isCertified 
                ? "linear-gradient(135deg, #f0fdf4 0%, #ffffff 100%)" 
                : isInvalidated 
                ? "linear-gradient(135deg, #fff1f2 0%, #ffffff 100%)"
                : "linear-gradient(135deg, #f8fafc 0%, #ffffff 100%)",
              border: `1px solid ${isCertified ? "#bbf7d0" : isInvalidated ? "#fecaca" : "#e2e8f0"}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "14px",
              marginBottom: "16px",
            }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px", flexWrap: "wrap" }}>
                  <span style={{
                    fontSize: "10px",
                    fontWeight: 800,
                    padding: "2px 8px",
                    borderRadius: "4px",
                    background: isCertified ? "#16a34a" : isInvalidated ? "#dc2626" : "#64748b",
                    color: "#ffffff",
                    textTransform: "uppercase",
                  }}>
                    {isCertified 
                      ? "MODEL CERTIFIED · ZERO LEAKAGE" 
                      : isInvalidated 
                      ? "MODEL INVALIDATED · GOVERNANCE REJECTED" 
                      : "MODEL NOT CONFIGURED"}
                  </span>
                  <strong style={{ fontSize: "13px", color: isCertified ? "#14532d" : isInvalidated ? "#991b1b" : "#334155" }}>
                    {isCertified
                      ? `Certified Predictive Model: ${artifact?.algorithm}`
                      : isInvalidated
                      ? `Governance Invalidation: ${artifact?.invalidationReason || "Out-of-sample metric failure or target leakage detected."}`
                      : "Velora Governance Rule: Predictive individual risk scores require validated training."}
                  </strong>
                </div>
                <p style={{ margin: 0, fontSize: "11.5px", color: isCertified ? "#166534" : isInvalidated ? "#7f1d1d" : "#64748b" }}>
                  {isCertified
                    ? `Trained on ${artifact?.trainingRowCount.toLocaleString()} accounts (70%); validated out-of-sample on ${artifact?.testRowCount.toLocaleString()} held-out accounts (30%). Clean pre-outcome feature whitelist strictly enforced.`
                    : isInvalidated
                    ? "Production prediction scoring and downstream automated interventions are disabled until all 5 data-science governance gates pass cleanly."
                    : "Predictive individual risk scores are locked until an out-of-sample holdout test is executed. Velora never displays fabricated predictions."}
                </p>
              </div>

              <div>
                <button
                  className="control-button primary"
                  disabled={trainMutation.isPending || !status?.readiness.targetMapped}
                  onClick={() => trainMutation.mutate()}
                  style={isInvalidated ? { background: "#dc2626", borderColor: "#dc2626" } : undefined}
                >
                  {trainMutation.isPending ? (
                    <>Training on Holdout Split...</>
                  ) : isTrained ? (
                    <><RefreshCw style={{ width: 13, height: 13 }} /> Retrain &amp; Re-evaluate Model</>
                  ) : (
                    <><BrainCircuit style={{ width: 13, height: 13 }} /> Train &amp; Validate Baseline Model</>
                  )}
                </button>
              </div>
            </div>
          );
        })()}

        {/* Governance Diagnostics Gate Breakdown */}
        {isTrained && artifact?.governanceDiagnostics && artifact.governanceDiagnostics.length > 0 && (
          <article className="workspace-surface" style={{ marginBottom: "16px" }}>
            <div className="workspace-heading">
              <div>
                <span className="eyebrow">AUDITABLE DIAGNOSTICS</span>
                <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>
                  Data Science Certification Gates ({artifact.governanceDiagnostics.filter(g => g.passed).length} / {artifact.governanceDiagnostics.length} Passed)
                </h3>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", marginTop: "12px" }}>
              {artifact.governanceDiagnostics.map((g, idx) => (
                <div key={idx} style={{
                  padding: "12px",
                  borderRadius: "8px",
                  background: g.passed ? "#f0fdf4" : "#fff1f2",
                  border: `1px solid ${g.passed ? "#bbf7d0" : "#fecaca"}`
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                    <span style={{ fontSize: "10.5px", fontWeight: 800, color: g.passed ? "#166534" : "#991b1b" }}>
                      {g.gateName}
                    </span>
                    <span style={{
                      fontSize: "9px",
                      fontWeight: 800,
                      padding: "1px 6px",
                      borderRadius: "4px",
                      background: g.passed ? "#dcfce7" : "#fee2e2",
                      color: g.passed ? "#15803d" : "#dc2626"
                    }}>
                      {g.passed ? "PASSED" : "FAILED"}
                    </span>
                  </div>
                  <div style={{ fontSize: "12px", fontWeight: 700, color: "#0f172a" }}>
                    Observed: {g.value}
                  </div>
                  <div style={{ fontSize: "10px", color: "#64748b", margin: "2px 0 4px" }}>
                    Requirement: {g.threshold}
                  </div>
                  <p style={{ margin: 0, fontSize: "11px", color: g.passed ? "#14532d" : "#7f1d1d" }}>
                    {g.details}
                  </p>
                </div>
              ))}
            </div>
          </article>
        )}

        {/* 4-Step Readiness Audit Checklist */}
        <article className="workspace-surface" style={{ marginBottom: "16px" }}>
          <div className="workspace-heading">
            <div>
              <span className="eyebrow">DATA SCIENCE GOVERNANCE</span>
              <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>
                Predictive Model Readiness &amp; Certification Gates
              </h3>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px", marginTop: "12px" }}>
            <div style={{ padding: "12px", borderRadius: "8px", background: status?.readiness.targetMapped ? "#f0fdf4" : "#fff1f2", border: `1px solid ${status?.readiness.targetMapped ? "#bbf7d0" : "#fecaca"}` }}>
              <span style={{ fontSize: "10px", fontWeight: 800, color: status?.readiness.targetMapped ? "#16a34a" : "#dc2626", textTransform: "uppercase" }}>
                1. Target Variable: {status?.readiness.targetMapped ? "CONFIRMED" : "MISSING"}
              </span>
              <h4 style={{ margin: "4px 0 2px", fontSize: "12.5px", color: "#0f172a" }}>
                {status?.readiness.targetColumn ?? "Churn Flag Column"}
              </h4>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>
                {status?.readiness.targetMapped ? "Binary outcome column mapped and validated." : "Map Churn Flag in Dataset Setup."}
              </p>
            </div>

            <div style={{ padding: "12px", borderRadius: "8px", background: status?.readiness.hasPredictors ? "#f0fdf4" : "#fff1f2", border: `1px solid ${status?.readiness.hasPredictors ? "#bbf7d0" : "#fecaca"}` }}>
              <span style={{ fontSize: "10px", fontWeight: 800, color: status?.readiness.hasPredictors ? "#16a34a" : "#dc2626", textTransform: "uppercase" }}>
                2. Feature Matrix: {status?.readiness.hasPredictors ? "CONFIRMED" : "PENDING"}
              </span>
              <h4 style={{ margin: "4px 0 2px", fontSize: "12.5px", color: "#0f172a" }}>
                {artifact ? `${artifact.featureNames.length} Engineered Predictors` : "Attributes Available"}
              </h4>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>
                Categorical one-hot dummies and standardized numeric predictors.
              </p>
            </div>

            <div style={{ padding: "12px", borderRadius: "8px", background: isTrained ? "#f0fdf4" : "#fffbeb", border: `1px solid ${isTrained ? "#bbf7d0" : "#fed7aa"}` }}>
              <span style={{ fontSize: "10px", fontWeight: 800, color: isTrained ? "#16a34a" : "#ea580c", textTransform: "uppercase" }}>
                3. Holdout Split: {isTrained ? "VALIDATED" : "PENDING TRAINING"}
              </span>
              <h4 style={{ margin: "4px 0 2px", fontSize: "12.5px", color: "#0f172a" }}>
                {isTrained ? `${artifact?.testRowCount.toLocaleString()} Test Accounts (30%)` : "70% Train / 30% Test"}
              </h4>
              <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>
                Deterministic stratified split ensures zero data leakage.
              </p>
            </div>

            {(() => {
              const certStatus = artifact?.certificationStatus;
              const isCert = certStatus === "CERTIFIED";
              const isInvalid = certStatus === "INVALIDATED" || certStatus === "BLOCKED";
              const bg = isCert ? "#f0fdf4" : isInvalid ? "#fff1f2" : isTrained ? "#f8fafc" : "#fffbeb";
              const border = isCert ? "#bbf7d0" : isInvalid ? "#fecaca" : isTrained ? "#e2e8f0" : "#fed7aa";
              const color = isCert ? "#16a34a" : isInvalid ? "#dc2626" : isTrained ? "#475569" : "#ea580c";
              const label = certStatus ? certStatus : isTrained ? "EVALUATED" : "LOCKED";
              return (
                <div style={{ padding: "12px", borderRadius: "8px", background: bg, border: `1px solid ${border}` }}>
                  <span style={{ fontSize: "10px", fontWeight: 800, color, textTransform: "uppercase" }}>
                    4. Model Certification: {label}
                  </span>
                  <h4 style={{ margin: "4px 0 2px", fontSize: "12.5px", color: "#0f172a" }}>
                    {isTrained ? `ROC-AUC: ${evalMetrics?.rocAuc.toFixed(3)} (${isCert ? "CERTIFIED" : isInvalid ? "INVALIDATED" : "EVALUATED"})` : "ROC-AUC & F1 Withheld"}
                  </h4>
                  <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>
                    {isCert
                      ? "All 5 diagnostic gates passed on out-of-sample held-out data."
                      : isInvalid
                      ? `Gate Failure: ${artifact?.invalidationReason ?? "Diagnostic threshold failed"}`
                      : "Evaluated exclusively on out-of-sample held-out data."}
                  </p>
                </div>
              );
            })()}
          </div>
        </article>

        {isTrained && evalMetrics && (
          <>
            {/* Out-of-Sample Evaluation Metrics */}
            <section className="kpi-grid">
              <article className="metric-card">
                <div className="metric-heading">
                  <span className="metric-glyph" style={{ background: "#edf0ff", color: "#3858df" }}><Activity /></span>
                  Holdout ROC-AUC
                </div>
                <div className="metric-value">{evalMetrics.rocAuc.toFixed(3)}</div>
                <div className="metric-trend neutral"><span><strong>Discrimination index</strong> (Random = 0.500)</span></div>
              </article>

              <article className="metric-card">
                <div className="metric-heading">
                  <span className="metric-glyph" style={{ background: "#f3eafe", color: "#9349db" }}><Target /></span>
                  Holdout PR-AUC
                </div>
                <div className="metric-value">{evalMetrics.prAuc.toFixed(3)}</div>
                <div className="metric-trend neutral"><span><strong>Precision-Recall curve</strong> area</span></div>
              </article>

              <article className="metric-card">
                <div className="metric-heading">
                  <span className="metric-glyph" style={{ background: "#e8f8ef", color: "#1ba565" }}><CheckCircle2 /></span>
                  Brier Score
                </div>
                <div className="metric-value">{evalMetrics.brierScore.toFixed(3)}</div>
                <div className="metric-trend neutral"><span><strong>Mean squared error</strong> (0 = perfect)</span></div>
              </article>

              <article className="metric-card">
                <div className="metric-heading">
                  <span className="metric-glyph" style={{ background: "#fff6e6", color: "#d98a13" }}><FileCheck2 /></span>
                  Precision / Recall (F1)
                </div>
                <div className="metric-value">{formatPercent(evalMetrics.precision * 100)} / {formatPercent(evalMetrics.recall * 100)}</div>
                <div className="metric-trend neutral"><span><strong>F1: {evalMetrics.f1Score.toFixed(3)}</strong> at threshold {evalMetrics.decisionThreshold}</span></div>
              </article>
            </section>

            {/* Confusion Matrix & Feature Drivers */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px", marginTop: "16px" }}>
              {/* Out-of-Sample Confusion Matrix */}
              <article className="workspace-surface" style={{ margin: 0 }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">HOLDOUT EVALUATION (N={artifact.testRowCount.toLocaleString()})</span>
                    <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>Certified Confusion Matrix</h3>
                  </div>
                </div>

                <div style={{ marginTop: "14px" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px", textAlign: "center" }}>
                    <thead>
                      <tr style={{ background: "#f8fafc" }}>
                        <th style={{ padding: "8px", border: "1px solid #e2e8f0", textAlign: "left" }}>Actual Outcome</th>
                        <th style={{ padding: "8px", border: "1px solid #e2e8f0" }}>Predicted Churn</th>
                        <th style={{ padding: "8px", border: "1px solid #e2e8f0" }}>Predicted Active</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ padding: "10px", border: "1px solid #e2e8f0", fontWeight: 700, textAlign: "left" }}>Actual Churned (1)</td>
                        <td style={{ padding: "10px", border: "1px solid #e2e8f0", background: "#f0fdf4", color: "#166534", fontWeight: 800 }}>
                          TP: {formatCount(evalMetrics.confusionMatrix.truePositives)}
                        </td>
                        <td style={{ padding: "10px", border: "1px solid #e2e8f0", background: "#fff1f2", color: "#991b1b" }}>
                          FN: {formatCount(evalMetrics.confusionMatrix.falseNegatives)}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ padding: "10px", border: "1px solid #e2e8f0", fontWeight: 700, textAlign: "left" }}>Actual Active (0)</td>
                        <td style={{ padding: "10px", border: "1px solid #e2e8f0", background: "#fff1f2", color: "#991b1b" }}>
                          FP: {formatCount(evalMetrics.confusionMatrix.falsePositives)}
                        </td>
                        <td style={{ padding: "10px", border: "1px solid #e2e8f0", background: "#f0fdf4", color: "#166534", fontWeight: 800 }}>
                          TN: {formatCount(evalMetrics.confusionMatrix.trueNegatives)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  <div style={{ marginTop: "8px", fontSize: "11px", color: "#64748b" }}>
                    Accuracy on test holdout: <strong>{formatPercent(evalMetrics.accuracy * 100)}</strong> · Classification threshold: <strong>{evalMetrics.decisionThreshold}</strong>
                  </div>
                </div>
              </article>

              {/* Top Feature Drivers */}
              <article className="workspace-surface" style={{ margin: 0 }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">STATISTICAL INFERENCE</span>
                    <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>Primary Model Drivers (Weights)</h3>
                  </div>
                </div>

                <div style={{ display: "grid", gap: "8px", marginTop: "14px" }}>
                  {artifact.topDrivers.map((d) => (
                    <div key={d.feature} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 10px", borderRadius: "6px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "11.5px" }}>
                      <span style={{ fontWeight: 600, color: "#1e293b" }}>{d.feature}</span>
                      <span style={{
                        fontSize: "10px",
                        fontWeight: 800,
                        padding: "2px 6px",
                        borderRadius: "4px",
                        background: d.direction === "risk_driver" ? "#fee2e2" : "#dcfce7",
                        color: d.direction === "risk_driver" ? "#dc2626" : "#15803d",
                      }}>
                        {d.direction === "risk_driver" ? `+${d.coefficient} (Increases Risk)` : `${d.coefficient} (Protective Anchor)`}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            </div>

            {/* Feature Governance & Leakage Prevention Audit Table */}
            {artifact?.featureGovernance && (
              <article className="workspace-surface" style={{ marginTop: "16px" }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">FEATURE GOVERNANCE &amp; TARGET LEAKAGE AUDIT</span>
                    <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>
                      Pre-Outcome Variable Certification (8-Field Governance Schema)
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "11.5px", color: "#64748b" }}>
                      Strict pre-outcome whitelist enforced: only variables available before churn occurrence are approved for training. All post-outcome columns, experiment flags, and target proxies are quarantined.
                    </p>
                  </div>

                  <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "3px", borderRadius: "8px" }}>
                    <button
                      className={`control-button ${govFilter === "ALL" ? "primary" : ""}`}
                      style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                      onClick={() => setGovFilter("ALL")}
                    >
                      All Columns ({artifact.featureGovernance.length})
                    </button>
                    <button
                      className={`control-button ${govFilter === "APPROVED" ? "primary" : ""}`}
                      style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                      onClick={() => setGovFilter("APPROVED")}
                    >
                      Approved Pre-Outcome ({artifact.featureGovernance.filter(f => f.approvedForModeling).length})
                    </button>
                    <button
                      className={`control-button ${govFilter === "REJECTED" ? "primary" : ""}`}
                      style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                      onClick={() => setGovFilter("REJECTED")}
                    >
                      Quarantined / Excluded ({artifact.featureGovernance.filter(f => !f.approvedForModeling).length})
                    </button>
                  </div>
                </div>

                <div className="workspace-table-wrap" style={{ marginTop: "14px", maxHeight: "360px", overflowY: "auto" }}>
                  <table className="workspace-table">
                    <thead>
                      <tr>
                        <th>Feature Name</th>
                        <th>Source Column</th>
                        <th>Available at Prediction</th>
                        <th>Future Info</th>
                        <th>Derived from Target</th>
                        <th>Post-Outcome</th>
                        <th>Governance Status</th>
                        <th>Audit Rationale</th>
                      </tr>
                    </thead>
                    <tbody>
                      {artifact.featureGovernance
                        .filter(f => {
                          if (govFilter === "APPROVED") return f.approvedForModeling;
                          if (govFilter === "REJECTED") return !f.approvedForModeling;
                          return true;
                        })
                        .map(f => (
                          <tr key={f.sourceColumn}>
                            <td><strong>{f.featureName}</strong></td>
                            <td><code>{f.sourceColumn}</code></td>
                            <td>
                              <span style={{ fontSize: "11px", color: f.availableAtPredictionTime ? "#16a34a" : "#dc2626", fontWeight: 700 }}>
                                {f.availableAtPredictionTime ? "Yes" : "No"}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontSize: "11px", color: f.futureInformation ? "#dc2626" : "#64748b", fontWeight: f.futureInformation ? 700 : 400 }}>
                                {f.futureInformation ? "Yes (Leak)" : "No"}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontSize: "11px", color: f.derivedFromTarget ? "#dc2626" : "#64748b", fontWeight: f.derivedFromTarget ? 700 : 400 }}>
                                {f.derivedFromTarget ? "Yes (Leak)" : "No"}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontSize: "11px", color: f.derivedFromPostOutcomeData ? "#dc2626" : "#64748b", fontWeight: f.derivedFromPostOutcomeData ? 700 : 400 }}>
                                {f.derivedFromPostOutcomeData ? "Yes (Post-Hoc)" : "No"}
                              </span>
                            </td>
                            <td>
                              <span style={{
                                fontSize: "10px",
                                fontWeight: 800,
                                padding: "2px 8px",
                                borderRadius: "4px",
                                background: f.approvedForModeling ? "#dcfce7" : "#fee2e2",
                                color: f.approvedForModeling ? "#15803d" : "#b91c1c",
                              }}>
                                {f.approvedForModeling ? "APPROVED" : "EXCLUDED"}
                              </span>
                            </td>
                            <td style={{ fontSize: "11.5px", color: "#475569" }}>
                              {f.reason}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </article>
            )}

            {/* Individual Customer Probabilistic Predictions Directory */}
            {artifact?.certificationStatus !== "CERTIFIED" ? (
              <article className="workspace-surface" style={{ marginTop: "16px", padding: "32px", textAlign: "center", background: "#fffafb", border: "1px solid #fee2e2" }}>
                <CircleAlert style={{ width: 36, height: 36, color: "#dc2626", margin: "0 auto 10px" }} />
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#991b1b", margin: "0 0 6px" }}>
                  Production Scoring Locked: Model Governance Check Failed
                </h3>
                <p style={{ maxWidth: "600px", margin: "0 auto 14px", fontSize: "12px", color: "#7f1d1d", lineHeight: 1.5 }}>
                  Under Velora Data Science Governance, individual customer probability predictions cannot be generated or consumed downstream when the model artifact is in state <strong>{artifact?.certificationStatus ?? "INVALIDATED"}</strong>.
                  {artifact?.invalidationReason && (
                    <span style={{ display: "block", marginTop: "6px", fontWeight: 700 }}>
                      Gate Failure: {artifact.invalidationReason}
                    </span>
                  )}
                </p>
                <button
                  className="control-button primary"
                  style={{ background: "#dc2626", borderColor: "#dc2626" }}
                  onClick={() => trainMutation.mutate()}
                  disabled={trainMutation.isPending}
                >
                  <RefreshCw style={{ width: 13, height: 13 }} /> Retrain &amp; Re-evaluate Model
                </button>
              </article>
            ) : (
              <article className="workspace-surface" style={{ marginTop: "16px" }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">PREDICTIVE CUSTOMER SCORING</span>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
                      Calibrated Customer Probability Predictions
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "11.5px", color: "#64748b" }}>
                      Probabilities represent model-estimated likelihoods, not certainty. Interventions should prioritize high-probability accounts with high commercial value.
                    </p>
                  </div>
                </div>

                {/* Toolbar */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", margin: "14px 0" }}>
                  <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "3px", borderRadius: "8px" }}>
                    {["ALL", "CRITICAL", "ELEVATED", "MODERATE", "LOW"].map(b => (
                      <button
                        key={b}
                        className={`control-button ${riskBand === b ? "primary" : ""}`}
                        style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                        onClick={() => { setRiskBand(b); setPage(1); }}
                      >
                        {b}
                      </button>
                    ))}
                  </div>

                  <div className="workspace-search" style={{ maxWidth: "300px" }}>
                    <input
                      type="text"
                      placeholder="Search customer ID..."
                      value={search}
                      onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    />
                  </div>
                </div>

              {/* Predictions Table */}
              <div className="workspace-table-wrap">
                <table className="workspace-table">
                  <thead>
                    <tr>
                      <th>Customer ID</th>
                      <th>Estimated Churn Probability</th>
                      <th>Risk Band</th>
                      <th>Top Contributing Predictors</th>
                      <th>Model Artifact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {predictions.map(p => (
                      <tr key={p.customerId}>
                        <td>
                          <strong>{p.customerId}</strong>
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <strong style={{
                              color: p.predictedProbabilityPct >= 60 ? "#dc2626" : p.predictedProbabilityPct >= 35 ? "#ea580c" : "#16a34a"
                            }}>
                              {p.predictedProbabilityPct.toFixed(1)}%
                            </strong>
                            <div style={{ width: "60px", height: "6px", background: "#f1f5f9", borderRadius: "3px", overflow: "hidden" }}>
                              <div style={{
                                width: `${p.predictedProbabilityPct}%`,
                                height: "100%",
                                background: p.predictedProbabilityPct >= 60 ? "#dc2626" : p.predictedProbabilityPct >= 35 ? "#ea580c" : "#16a34a",
                              }} />
                            </div>
                          </div>
                        </td>
                        <td>
                          <span style={{
                            fontSize: "9.5px",
                            fontWeight: 800,
                            padding: "2px 6px",
                            borderRadius: "4px",
                            background: p.riskBand === "CRITICAL" ? "#fee2e2" : p.riskBand === "ELEVATED" ? "#ffedd5" : "#f1f5f9",
                            color: p.riskBand === "CRITICAL" ? "#dc2626" : p.riskBand === "ELEVATED" ? "#c2410c" : "#475569",
                          }}>
                            {p.riskBand}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: "11px", color: "#475569" }}>
                            {p.topFactors.map(f => `${f.feature} (${f.contribution > 0 ? "+" : ""}${f.contribution})`).join(" · ")}
                          </span>
                        </td>
                        <td>
                          <code style={{ fontSize: "10px", color: "#64748b" }}>{p.modelVersion}</code>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "12px 16px",
                borderTop: "1px solid #e2e8f0",
                background: "#f8fafc",
                fontSize: "12px",
                color: "#64748b"
              }}>
                <div>Showing <strong>{((page - 1) * pageSize) + 1}</strong> to <strong>{Math.min(page * pageSize, totalCount)}</strong> of <strong>{formatCount(totalCount)}</strong> accounts</div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <button className="control-button" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
                    <ChevronLeft style={{ width: 14, height: 14 }} /> Prev
                  </button>
                  <span>Page {page} of {totalPages}</span>
                  <button className="control-button" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
                    Next <ChevronRight style={{ width: 14, height: 14 }} />
                  </button>
                </div>
              </div>
            </article>
          )}
        </>
      )}
      </section>
    </VeloraShell>
  );
}
