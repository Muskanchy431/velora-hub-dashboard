import { VeloraShell } from "@/components/VeloraShell";
import { MetricExplainer } from "@/components/MetricExplainer";
import { useAuth } from "@/_core/hooks/useAuth";
import { updateWorkspaceModelTrained } from "@/lib/workspaceCache";
import { trpc } from "@/lib/trpc";
import {
  Activity,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  FileCheck2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

function formatCount(val: number | null | undefined): string {
  if (val === null || val === undefined) return "—";
  return val.toLocaleString("en-US");
}

function formatPercent(val: number | null | undefined): string {
  if (val === null || val === undefined) return "—";
  return `${val.toFixed(1)}%`;
}

function getBusinessBandLabel(band: string): string {
  switch (band) {
    case "CRITICAL":
      return "High likelihood of leaving";
    case "ELEVATED":
      return "Needs attention";
    case "MODERATE":
      return "Keep an eye on";
    default:
      return "Low likelihood of leaving";
  }
}

function getReliabilityText(rocAuc?: number): { label: string; detail: string } {
  if (!rocAuc) {
    return { label: "Not yet evaluated", detail: "Run a check on your data to measure how reliable predictions are." };
  }
  if (rocAuc >= 0.8) {
    return { label: "High reliability", detail: `Correctly separates higher-risk customers in most historical comparisons (${Math.round(rocAuc * 100)}% discrimination score).` };
  }
  if (rocAuc >= 0.7) {
    return { label: "Good reliability", detail: `Useful for prioritizing outreach, though best combined with human judgment (${Math.round(rocAuc * 100)}% score).` };
  }
  return { label: "Experimental / Limited", detail: "Current data gives only modest predictive clues. Use group patterns before relying on individual scores." };
}

export default function Predictions() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [search, setSearch] = useState("");
  const [riskBand, setRiskBand] = useState<string>("ALL");
  const [govFilter, setGovFilter] = useState<"ALL" | "APPROVED" | "REJECTED">("ALL");
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);

  const utils = trpc.useUtils();
  const activeDataset = trpc.dataset.active.useQuery(undefined, { enabled: isAuthenticated });
  const modelStatusQuery = trpc.model.status.useQuery(undefined, { enabled: isAuthenticated });
  const predictionsQuery = trpc.model.predictions.useQuery(
    {
      page,
      pageSize,
      search: search.trim() ? search.trim() : undefined,
      riskBand: riskBand !== "ALL" ? riskBand : undefined,
    },
    {
      enabled: isAuthenticated && Boolean(modelStatusQuery.data?.isTrained),
    }
  );

  const trainMutation = trpc.model.train.useMutation({
    onSuccess: async (res) => {
      await updateWorkspaceModelTrained(true);
      utils.model.status.invalidate();
      utils.model.predictions.invalidate();
      toast.success("Predictions Ready", {
        description: `Checked against ${res.artifact.testRowCount.toLocaleString()} past customers to confirm reliability.`,
      });
    },
    onError: (err) => {
      toast.error("Could not generate predictions", { description: err.message });
    },
  });

  if (!activeDataset.data && !activeDataset.isLoading) {
    return (
      <VeloraShell title="Predictions" subtitle="Identify customers who may need attention and understand why">
        <section className="workspace workspace-page">
          <div className="imported-data-empty">
            <Sparkles />
            <div>
              <strong>No Customer Dataset Connected</strong>
              <span>Upload your dataset or select a sample dataset on Overview to see if customer behavior predictions are supported.</span>
              <button className="control-button primary" onClick={() => setLocation("/")} style={{ marginTop: "12px" }}>
                Go to Overview &amp; Connect Dataset
              </button>
            </div>
          </div>
        </section>
      </VeloraShell>
    );
  }

  const status = modelStatusQuery.data;
  const isTrained = status?.isTrained ?? false;
  const artifact = status?.artifact;
  const evalMetrics = artifact?.evaluationMetrics;
  const targetMapped = status?.readiness.targetMapped ?? false;

  const isCertified = isTrained && artifact?.certificationStatus === "CERTIFIED";
  const isInvalidated = isTrained && artifact?.certificationStatus === "INVALIDATED";

  const predictions = predictionsQuery.data?.predictions ?? [];
  const totalCount = predictionsQuery.data?.totalCount ?? 0;
  const totalPages = predictionsQuery.data?.totalPages ?? 1;

  const reliability = getReliabilityText(evalMetrics?.rocAuc);

  return (
    <VeloraShell title="Predictions" subtitle="Spot customers who may leave, understand why, and see how reliable the forecast is">
      <section className="workspace" aria-label="Customer behavior predictions">
        {/* Level 1 Status Banner */}
        <div
          style={{
            padding: "18px 22px",
            borderRadius: "12px",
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
            marginBottom: "18px",
          }}
        >
          <div style={{ maxWidth: "740px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", flexWrap: "wrap" }}>
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 800,
                  padding: "2px 8px",
                  borderRadius: "4px",
                  background: isCertified ? "#16a34a" : isInvalidated ? "#dc2626" : "#475569",
                  color: "#ffffff",
                  textTransform: "uppercase",
                }}
              >
                {isCertified
                  ? "Predictions Ready & Checked"
                  : isInvalidated
                  ? "Needs Review Before Using"
                  : targetMapped
                  ? "Ready to Analyze"
                  : "Not Available for This File"}
              </span>
              <strong style={{ fontSize: "14px", color: isCertified ? "#14532d" : isInvalidated ? "#991b1b" : "#0f172a" }}>
                {isCertified
                  ? "Customer likelihood scores are active and tested against past outcomes"
                  : isInvalidated
                  ? "These predictions did not pass our reliability checks"
                  : targetMapped
                  ? "See which customers may need attention based on your historical patterns"
                  : "This dataset does not include past cancellation outcomes"}
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: "12.5px", color: isCertified ? "#166534" : isInvalidated ? "#7f1d1d" : "#475569", lineHeight: 1.5 }}>
              {isCertified
                ? `Trained on ${artifact?.trainingRowCount.toLocaleString()} customers and tested on ${artifact?.testRowCount.toLocaleString()} held-out customers. These scores show estimated likelihood based on past behavior, not guaranteed future events.`
                : isInvalidated
                ? `Reason: ${artifact?.invalidationReason || "The data did not meet quality or leakage standards."} Velora withholds individual scores unless checks pass.`
                : targetMapped
                ? "Click the button to examine past patterns in your file, check reliability on a held-out sample, and flag customers who may need follow-up."
                : "Forecasting which customers might leave requires a column showing who stayed vs. left (or cancelled). You can still explore customer groups and revenue in Overview and Segments."}
            </p>
          </div>

          <div>
            {targetMapped && (
              <button
                className="control-button primary"
                disabled={trainMutation.isPending}
                onClick={() => trainMutation.mutate()}
                style={isInvalidated ? { background: "#dc2626", borderColor: "#dc2626" } : undefined}
              >
                {trainMutation.isPending ? (
                  <>Analyzing customer patterns...</>
                ) : isTrained ? (
                  <>
                    <RefreshCw style={{ width: 13, height: 13 }} /> Re-check Predictions
                  </>
                ) : (
                  <>
                    <BrainCircuit style={{ width: 13, height: 13 }} /> Generate Customer Predictions
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Plain-Language Summary Cards when trained */}
        {isTrained && evalMetrics && (
          <>
            <section className="kpi-grid" style={{ marginBottom: "16px" }}>
              <article className="metric-card">
                <div className="metric-heading" style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <span className="metric-glyph" style={{ background: "#e8f8ef", color: "#1ba565" }}><ShieldCheck /></span>
                    How Reliable This Is
                  </span>
                  <MetricExplainer
                    title="Prediction Reliability"
                    whatItMeans="Measures how well the pattern matches real customer outcomes on customers held back during testing."
                    whyItMatters="Prevents acting on unreliable guesses."
                    howCalculated="Tested predictions against 30% of past customers that were hidden during pattern discovery."
                  />
                </div>
                <div className="metric-value" style={{ fontSize: "20px" }}>{reliability.label}</div>
                <div className="metric-trend neutral"><span>{reliability.detail}</span></div>
              </article>

              <article className="metric-card">
                <div className="metric-heading">
                  <span className="metric-glyph" style={{ background: "#edf0ff", color: "#3858df" }}><Target /></span>
                  Overall Accuracy on Test Sample
                </div>
                <div className="metric-value">{formatPercent(evalMetrics.accuracy * 100)}</div>
                <div className="metric-trend neutral"><span>Tested on {formatCount(artifact.testRowCount)} customers</span></div>
              </article>

              <article className="metric-card">
                <div className="metric-heading">
                  <span className="metric-glyph" style={{ background: "#f3eafe", color: "#9349db" }}><Sparkles /></span>
                  Top Influencing Factors
                </div>
                <div className="metric-value" style={{ fontSize: "15px", lineHeight: 1.35 }}>
                  {artifact.topDrivers.slice(0, 2).map(d => d.feature).join(", ") || "Multiple attributes"}
                </div>
                <div className="metric-trend neutral"><span>Strongest clues in your file</span></div>
              </article>
            </section>

            {/* Primary Factors Explaining What Influences Results */}
            <article className="workspace-surface" style={{ marginBottom: "16px" }}>
              <div className="workspace-heading">
                <div>
                  <span className="eyebrow">KEY DRIVERS</span>
                  <h3 style={{ margin: 0, fontSize: "15px", fontWeight: 800 }}>Factors Influencing the Result</h3>
                  <p style={{ margin: "2px 0 0", fontSize: "12px", color: "#64748b" }}>
                    The customer attributes that most strongly push likelihood up or keep customers active.
                  </p>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "10px", marginTop: "12px" }}>
                {artifact.topDrivers.slice(0, 8).map((d) => (
                  <div
                    key={d.feature}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      fontSize: "12px",
                    }}
                  >
                    <span style={{ fontWeight: 700, color: "#1e293b" }}>{d.feature}</span>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 800,
                        padding: "2px 8px",
                        borderRadius: "4px",
                        background: d.direction === "risk_driver" ? "#fee2e2" : "#dcfce7",
                        color: d.direction === "risk_driver" ? "#dc2626" : "#15803d",
                      }}
                    >
                      {d.direction === "risk_driver" ? "Increases Risk" : "Helps Retention"}
                    </span>
                  </div>
                ))}
              </div>
            </article>

            {/* Customer Likelihood Table */}
            {artifact?.certificationStatus !== "CERTIFIED" ? (
              <article className="workspace-surface" style={{ marginTop: "16px", padding: "32px", textAlign: "center", background: "#fffafb", border: "1px solid #fee2e2" }}>
                <CircleAlert style={{ width: 36, height: 36, color: "#dc2626", margin: "0 auto 10px" }} />
                <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#991b1b", margin: "0 0 6px" }}>
                  Individual Scores Withheld: Reliability Check Not Passed
                </h3>
                <p style={{ maxWidth: "600px", margin: "0 auto 14px", fontSize: "12.5px", color: "#7f1d1d", lineHeight: 1.5 }}>
                  Velora refuses to display unreliable individual scores as settled facts.{" "}
                  {artifact?.invalidationReason ? `Detail: ${artifact.invalidationReason}` : ""}
                </p>
              </article>
            ) : (
              <article className="workspace-surface" style={{ marginTop: "16px" }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">CUSTOMER OUTLOOK</span>
                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>
                      Customers Sorted by Likelihood of Leaving
                    </h3>
                    <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#64748b" }}>
                      Focus outreach on customers marked &quot;High likelihood of leaving&quot; or &quot;Needs attention&quot; alongside their key reasons.
                    </p>
                  </div>
                </div>

                {/* Toolbar */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", margin: "14px 0" }}>
                  <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "3px", borderRadius: "8px", flexWrap: "wrap", gap: "2px" }}>
                    {[
                      { id: "ALL", label: "All Customers" },
                      { id: "CRITICAL", label: "High Likelihood" },
                      { id: "ELEVATED", label: "Needs Attention" },
                      { id: "MODERATE", label: "Watch" },
                      { id: "LOW", label: "Low Likelihood" },
                    ].map((b) => (
                      <button
                        key={b.id}
                        className={`control-button ${riskBand === b.id ? "primary" : ""}`}
                        style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                        onClick={() => {
                          setRiskBand(b.id);
                          setPage(1);
                        }}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>

                  <div className="workspace-search" style={{ maxWidth: "300px" }}>
                    <input
                      type="text"
                      placeholder="Search by Customer ID..."
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>
                </div>

                {/* Predictions Table */}
                <div className="workspace-table-wrap">
                  <table className="workspace-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Estimated Likelihood</th>
                        <th>Classification</th>
                        <th>Why Flagged (Main Reasons)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {predictions.map((p) => (
                        <tr key={p.customerId}>
                          <td>
                            <strong>{p.customerId}</strong>
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                              <strong
                                style={{
                                  color: p.predictedProbabilityPct >= 60 ? "#dc2626" : p.predictedProbabilityPct >= 35 ? "#ea580c" : "#16a34a",
                                }}
                              >
                                {p.predictedProbabilityPct.toFixed(0)}%
                              </strong>
                              <div style={{ width: "60px", height: "6px", background: "#f1f5f9", borderRadius: "3px", overflow: "hidden" }}>
                                <div
                                  style={{
                                    width: `${p.predictedProbabilityPct}%`,
                                    height: "100%",
                                    background: p.predictedProbabilityPct >= 60 ? "#dc2626" : p.predictedProbabilityPct >= 35 ? "#ea580c" : "#16a34a",
                                  }}
                                />
                              </div>
                            </div>
                          </td>
                          <td>
                            <span
                              style={{
                                fontSize: "10px",
                                fontWeight: 800,
                                padding: "2px 8px",
                                borderRadius: "4px",
                                background: p.riskBand === "CRITICAL" ? "#fee2e2" : p.riskBand === "ELEVATED" ? "#ffedd5" : "#f1f5f9",
                                color: p.riskBand === "CRITICAL" ? "#dc2626" : p.riskBand === "ELEVATED" ? "#c2410c" : "#475569",
                              }}
                            >
                              {getBusinessBandLabel(p.riskBand)}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontSize: "11.5px", color: "#475569" }}>
                              {p.topFactors.map((f) => `${f.feature} (${f.direction === "increases_risk" ? "raises risk" : "helps retention"})`).join(" · ")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "12px 16px",
                    borderTop: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    fontSize: "12px",
                    color: "#64748b",
                  }}
                >
                  <div>
                    Showing <strong>{(page - 1) * pageSize + 1}</strong> to <strong>{Math.min(page * pageSize, totalCount)}</strong> of{" "}
                    <strong>{formatCount(totalCount)}</strong> customers
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <button className="control-button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                      <ChevronLeft style={{ width: 14, height: 14 }} /> Prev
                    </button>
                    <span>
                      Page {page} of {totalPages}
                    </span>
                    <button className="control-button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                      Next <ChevronRight style={{ width: 14, height: 14 }} />
                    </button>
                  </div>
                </div>
              </article>
            )}

            {/* LEVEL 3: OPTIONAL TECHNICAL MODEL DETAILS */}
            <article className="workspace-surface" style={{ marginTop: "16px" }}>
              <button
                type="button"
                onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  width: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: "13px",
                  fontWeight: 800,
                  color: "#0f172a",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <FileCheck2 style={{ width: 16, height: 16, color: "#6246ea" }} />
                  Technical Model Details &amp; Validation Metrics (Level 3 — Optional for Analysts)
                </span>
                {showTechnicalDetails ? <ChevronUp style={{ width: 16, height: 16 }} /> : <ChevronDown style={{ width: 16, height: 16 }} />}
              </button>

              {showTechnicalDetails && (
                <div style={{ marginTop: "16px", display: "grid", gap: "16px" }}>
                  {/* Technical Scores */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px" }}>
                    <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Algorithm</span>
                      <strong style={{ fontSize: "12px", color: "#0f172a" }}>{artifact.algorithm}</strong>
                    </div>
                    <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Holdout ROC-AUC</span>
                      <strong style={{ fontSize: "14px", color: "#0f172a" }}>{evalMetrics.rocAuc.toFixed(3)}</strong>
                    </div>
                    <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Holdout PR-AUC</span>
                      <strong style={{ fontSize: "14px", color: "#0f172a" }}>{evalMetrics.prAuc.toFixed(3)}</strong>
                    </div>
                    <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Brier Score</span>
                      <strong style={{ fontSize: "14px", color: "#0f172a" }}>{evalMetrics.brierScore.toFixed(3)}</strong>
                    </div>
                    <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Precision / Recall (F1)</span>
                      <strong style={{ fontSize: "13px", color: "#0f172a" }}>
                        {formatPercent(evalMetrics.precision * 100)} / {formatPercent(evalMetrics.recall * 100)} (F1 {evalMetrics.f1Score.toFixed(2)})
                      </strong>
                    </div>
                  </div>

                  {/* Governance Gates */}
                  {artifact.governanceDiagnostics?.length > 0 && (
                    <div>
                      <h4 style={{ margin: "0 0 8px", fontSize: "12px", fontWeight: 800, color: "#0f172a" }}>
                        Validation Checks ({artifact.governanceDiagnostics.filter((g) => g.passed).length}/{artifact.governanceDiagnostics.length} Passed)
                      </h4>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "8px" }}>
                        {artifact.governanceDiagnostics.map((g, idx) => (
                          <div key={idx} style={{ padding: "10px", borderRadius: "8px", background: g.passed ? "#f0fdf4" : "#fff1f2", border: `1px solid ${g.passed ? "#bbf7d0" : "#fecaca"}`, fontSize: "11px" }}>
                            <strong style={{ color: g.passed ? "#166534" : "#991b1b" }}>{g.gateName}</strong>
                            <div>Observed: {g.value} (Req: {g.threshold})</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Leakage Audit Table */}
                  {artifact.featureGovernance && (
                    <div>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", flexWrap: "wrap", gap: "8px" }}>
                        <h4 style={{ margin: 0, fontSize: "12px", fontWeight: 800, color: "#0f172a" }}>Feature &amp; Data Leakage Audit</h4>
                        <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "3px", borderRadius: "6px" }}>
                          {(["ALL", "APPROVED", "REJECTED"] as const).map((g) => (
                            <button
                              key={g}
                              className={`control-button ${govFilter === g ? "primary" : ""}`}
                              style={{ fontSize: "10.5px", padding: "3px 8px", height: "auto" }}
                              onClick={() => setGovFilter(g)}
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="workspace-table-wrap" style={{ maxHeight: "280px", overflowY: "auto" }}>
                        <table className="workspace-table">
                          <thead>
                            <tr>
                              <th>Feature</th>
                              <th>Source Column</th>
                              <th>Status</th>
                              <th>Reason</th>
                            </tr>
                          </thead>
                          <tbody>
                            {artifact.featureGovernance
                              .filter((f) => (govFilter === "APPROVED" ? f.approvedForModeling : govFilter === "REJECTED" ? !f.approvedForModeling : true))
                              .map((f) => (
                                <tr key={f.sourceColumn}>
                                  <td><strong>{f.featureName}</strong></td>
                                  <td><code>{f.sourceColumn}</code></td>
                                  <td>
                                    <span style={{ fontSize: "10px", fontWeight: 800, color: f.approvedForModeling ? "#15803d" : "#b91c1c" }}>
                                      {f.approvedForModeling ? "APPROVED" : "EXCLUDED"}
                                    </span>
                                  </td>
                                  <td style={{ fontSize: "11px" }}>{f.reason}</td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </article>
          </>
        )}
      </section>
    </VeloraShell>
  );
}
