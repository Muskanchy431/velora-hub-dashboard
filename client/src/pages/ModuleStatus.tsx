import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { 
  ArrowRight, 
  CheckCircle2, 
  Database, 
  FileBarChart2, 
  FileUp, 
  Info, 
  ShieldAlert, 
  ShieldCheck, 
  Printer, 
  Layers, 
  Target, 
  FlaskConical, 
  HelpCircle,
  FileText,
  Download
} from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

type ModuleKind = "analytics" | "alerts" | "reports";

const presentation = {
  analytics: { title: "Analytics", subtitle: "Customer group comparisons and revenue breakdown", icon: FileBarChart2 },
  alerts: { title: "Alerts", subtitle: "Notable customer risks and changes found in your data", icon: ShieldAlert },
  reports: { title: "Reports", subtitle: "Clear executive summary with supporting evidence and technical appendix", icon: Database },
} as const;

function formatValue(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function formatPercent(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : `${value.toFixed(1)}%`;
}

function formatCurrency(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  return `$${value.toFixed(2)}`;
}

export default function ModuleStatus({ kind }: { kind: ModuleKind }) {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const [activeTier, setActiveTier] = useState<1 | 2 | 3>(1);

  const query = trpc.intelligence.activeAnalytics.useQuery(undefined, { enabled: isAuthenticated });
  const data = query.data;
  const config = presentation[kind];
  const Icon = config.icon;
  const analytics = data?.analytics;

  if (!data || !analytics) {
    return (
      <VeloraShell title={config.title} subtitle={config.subtitle}>
        <section className="workspace workspace-page">
          <article className="module-empty">
            <Icon />
            <div>
              <span className="eyebrow">ACTIVE DATASET REQUIRED</span>
              <h2>Upload a customer dataset to activate {config.title}</h2>
              <p>Velora does not display analytical or reporting values without a confirmed dataset.</p>
              <button className="control-button primary" onClick={() => setLocation("/data")}>
                <FileUp />Upload Dataset
              </button>
            </div>
          </article>
        </section>
      </VeloraShell>
    );
  }

  // ANALYTICS MODULE
  if (kind === "analytics") {
    const brief = analytics.decisionBrief;
    const cohorts = analytics.segments ?? [];
    return (
      <VeloraShell title={config.title} subtitle={config.subtitle}>
        <section className="workspace workspace-page">
          <section className="workspace-metrics-grid">
            <article className="workspace-metric">
              <span className="workspace-metric-orbit violet" />
              <div>
                <span className="workspace-metric-label">Customer Entities</span>
                <strong>{formatValue(analytics.totalCustomers)}</strong>
                <small>COUNT DISTINCT mapped Customer ID</small>
              </div>
            </article>
            <article className="workspace-metric">
              <span className="workspace-metric-orbit mint" />
              <div>
                <span className="workspace-metric-label">{analytics.revenueSemantics ?? "Recorded Charges"}</span>
                <strong>{analytics.totalRevenue === null ? "—" : `${formatValue(analytics.totalRevenue)} units`}</strong>
                <small>{analytics.totalRevenue === null ? "Revenue unmapped" : "Aggregate portfolio charges"}</small>
              </div>
            </article>
            <article className="workspace-metric">
              <span className="workspace-metric-orbit amber" />
              <div>
                <span className="workspace-metric-label">Baseline Churn Rate</span>
                <strong>{analytics.churnRate === null ? "—" : `${analytics.churnRate.toFixed(1)}%`}</strong>
                <small>{formatValue(analytics.churnedCustomers)} confirmed losses</small>
              </div>
            </article>
            <article className="workspace-metric">
              <span className="workspace-metric-orbit coral" />
              <div>
                <span className="workspace-metric-label">Primary Concentration</span>
                <strong style={{ fontSize: "14px" }}>{brief?.summary.primaryProblemConcentration ?? "Evenly distributed"}</strong>
                <small>Highest relative risk concentration</small>
              </div>
            </article>
          </section>

          {/* Section: Validated Executive Findings */}
          <article className="workspace-surface" style={{ marginTop: "16px" }}>
            <div className="workspace-heading">
              <div>
                <span className="eyebrow">CONFIRMED DISCOVERY</span>
                <h2>Validated Cohort Findings (Passed 9-Point Gate)</h2>
                <p>Cohorts meeting all 9 criteria: data validity, sample N ≥ 30, comparison baseline, FDR q &lt; 0.05, materiality gap ≥ 3.0 pp, stability, business relevance, interpretive safety, and actionability.</p>
              </div>
            </div>

            <div style={{ marginTop: "14px", display: "grid", gap: "12px" }}>
              {brief?.findings?.map((f: any) => (
                <div key={f.id} style={{ padding: "16px", border: "1px solid #e2e8f0", borderRadius: "10px", background: "#ffffff" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <span style={{ fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "4px", background: "#0f172a", color: "#ffffff" }}>
                        RANK #{f.rank}
                      </span>
                      <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>{f.headline}</h3>
                    </div>
                    <span style={{ fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "4px", background: "#dcfce7", color: "#15803d" }}>
                      {f.decisionState}
                    </span>
                  </div>
                  <p style={{ margin: "4px 0 8px", fontSize: "12px", color: "#475569" }}>{f.businessImplication}</p>
                  <div style={{ display: "flex", gap: "16px", fontSize: "11px", color: "#64748b", flexWrap: "wrap", background: "#f8fafc", padding: "8px 10px", borderRadius: "6px" }}>
                    <span>Population: <strong>{formatValue(f.population)} ({f.populationShare?.toFixed(1)}%)</strong></span>
                    <span>Observed Churn: <strong>{formatPercent(f.observedChurnRate)}</strong></span>
                    <span>Relative Risk: <strong>{f.relativeRisk?.toFixed(2)}x</strong></span>
                    <span>FDR Adjusted p-value: <strong style={{ color: "#16a34a" }}>q = {f.dimensions?.evidence_strength?.fdr_q_value?.toFixed(4) ?? "< 0.05"}</strong></span>
                  </div>
                </div>
              ))}
            </div>
          </article>

          {/* Section: Secondary / Exploratory Cohorts */}
          {brief?.secondaryFindings && brief.secondaryFindings.length > 0 && (
            <article className="workspace-surface" style={{ marginTop: "16px" }}>
              <div className="workspace-heading">
                <div>
                  <span className="eyebrow">EXPLORATORY COHORTS</span>
                  <h2>Secondary Cohorts in Monitoring</h2>
                  <p>Cohorts retained in exploratory analytics that did not breach the threshold for executive prime focus.</p>
                </div>
              </div>

              <div style={{ marginTop: "12px", display: "grid", gap: "10px" }}>
                {brief.secondaryFindings.map((f: any) => (
                  <div key={f.id} style={{ padding: "12px 14px", border: "1px solid #e2e8f0", borderRadius: "8px", background: "#f8fafc" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong style={{ fontSize: "12.5px", color: "#1e293b" }}>{f.headline}</strong>
                      <span style={{ fontSize: "10px", color: "#64748b" }}>{f.ranking_rationale}</span>
                    </div>
                    <div style={{ display: "flex", gap: "14px", fontSize: "11px", color: "#64748b", marginTop: "6px" }}>
                      <span>Accounts: <strong>{formatValue(f.population)}</strong></span>
                      <span>Observed Churn: <strong>{formatPercent(f.observedChurnRate)}</strong></span>
                      <span>Relative Risk: <strong>{f.relativeRisk?.toFixed(2)}x</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </article>
          )}
        </section>
      </VeloraShell>
    );
  }

  // ALERTS MODULE
  if (kind === "alerts") {
    const alertsList = [...analytics.alerts];
    return (
      <VeloraShell title={config.title} subtitle={config.subtitle}>
        <section className="workspace workspace-page">
          <article className="workspace-surface">
            <div className="workspace-heading">
              <div>
                <span className="eyebrow">REAL-TIME RISK SURVEILLANCE</span>
                <h2>Evidence-Based Anomaly &amp; Risk Alerts</h2>
                <p>Alerts trigger exclusively when empirical conditions breach statistical risk and materiality thresholds.</p>
              </div>
            </div>

            {alertsList.length ? (
              <div className="module-status-list" style={{ marginTop: "16px" }}>
                {alertsList.map((alert: any, idx: number) => (
                  <div key={idx} style={{ padding: "16px", border: "1px solid #fee2e2", borderRadius: "10px", background: "#fffafb", display: "flex", alignItems: "center", gap: "14px", marginBottom: "10px" }}>
                    <div style={{ padding: "8px", borderRadius: "8px", background: "#fee2e2", color: "#dc2626" }}>
                      <ShieldAlert style={{ width: 20, height: 20 }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <strong style={{ fontSize: "13px", color: "#991b1b" }}>{alert.title}</strong>
                      <p style={{ margin: "3px 0 0", fontSize: "11.5px", color: "#475569" }}>{alert.detail}</p>
                    </div>
                    <b style={{ fontSize: "11px", color: "#dc2626" }}>{formatValue(alert.affectedCustomers)} entities</b>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: "30px", textAlign: "center", color: "#16a34a" }}>
                <CheckCircle2 style={{ width: 32, height: 32, margin: "0 auto 10px" }} />
                <strong style={{ display: "block", fontSize: "14px" }}>Portfolio Stability: Normal</strong>
                <span style={{ fontSize: "12px", color: "#64748b" }}>No severe cohort divergence detected above threshold in the active dataset snapshot.</span>
              </div>
            )}
          </article>
        </section>
      </VeloraShell>
    );
  }

  // REPORTS MODULE (3-Tier Progressive Executive Report)
  const brief = analytics.decisionBrief;
  const cohorts = analytics.segments ?? [];
  const metrics = analytics.metrics ?? {};

  const handleExportJson = () => {
    const reportData = {
      reportTitle: "Velora Hub Executive Customer Intelligence Report",
      generatedAt: new Date().toISOString(),
      dataset: {
        id: data?.dataset.id,
        name: data?.dataset.name,
        rowCount: data?.dataset.rowCount,
      },
      tier1_executiveDecisionBrief: {
        headline: brief?.summary.statusHeadline,
        primaryProblemConcentration: brief?.summary.primaryProblemConcentration,
        totalCustomers: analytics.totalCustomers,
        churnRate: analytics.churnRate,
        totalRevenue: analytics.totalRevenue,
        findings: brief?.findings,
        recommendedActions: brief?.recommendedActions,
      },
      tier2_evidenceAndCohorts: {
        baselineChurnRate: analytics.churnRate,
        cohorts: cohorts,
      },
      tier3_appendixAndAuditTrail: {
        metricContracts: metrics,
        modelGovernance: analytics.predictiveModel ? {
          certificationStatus: analytics.predictiveModel.certificationStatus,
          rocAuc: analytics.predictiveModel.evaluationMetrics?.rocAuc,
          prAuc: analytics.predictiveModel.evaluationMetrics?.prAuc,
          brierScore: analytics.predictiveModel.evaluationMetrics?.brierScore,
          diagnosticGates: analytics.predictiveModel.diagnosticGates,
        } : null,
      },
    };
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Velora_Executive_Report_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Executive report exported as JSON");
  };

  return (
    <VeloraShell title={config.title} subtitle={config.subtitle}>
      <section className="workspace workspace-page">
        {/* Tier Selector Tab Bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", flexWrap: "wrap", gap: "10px" }}>
          <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "4px", borderRadius: "8px" }}>
            <button
              className={`control-button ${activeTier === 1 ? "primary" : ""}`}
              style={{ fontSize: "11.5px", padding: "6px 14px", height: "auto" }}
              onClick={() => setActiveTier(1)}
            >
              1. Executive Summary (1 Page)
            </button>
            <button
              className={`control-button ${activeTier === 2 ? "primary" : ""}`}
              style={{ fontSize: "11.5px", padding: "6px 14px", height: "auto" }}
              onClick={() => setActiveTier(2)}
            >
              2. Supporting Evidence &amp; Customer Groups
            </button>
            <button
              className={`control-button ${activeTier === 3 ? "primary" : ""}`}
              style={{ fontSize: "11.5px", padding: "6px 14px", height: "auto" }}
              onClick={() => setActiveTier(3)}
            >
              3. Technical Appendix &amp; Methodology
            </button>
          </div>

          <div style={{ display: "flex", gap: "8px" }}>
            <button className="control-button" onClick={handleExportJson}>
              <Download style={{ width: 14, height: 14 }} />
              Export JSON
            </button>
            <button className="control-button primary" onClick={() => window.print()}>
              <Printer style={{ width: 14, height: 14 }} />
              Print / Export Document
            </button>
          </div>
        </div>

        {/* TIER 1: Executive Decision Brief */}
        {activeTier === 1 && (
          <article className="workspace-surface" style={{ padding: "24px" }}>
            <div style={{ borderBottom: "2px solid #0f172a", paddingBottom: "14px", marginBottom: "18px" }}>
              <span style={{ fontSize: "10px", fontWeight: 900, background: "#0f172a", color: "#ffffff", padding: "2px 8px", borderRadius: "4px", letterSpacing: "0.06em" }}>
                LEVEL 1 · EXECUTIVE SUMMARY
              </span>
              <h1 style={{ fontSize: "20px", fontWeight: 900, color: "#0f172a", margin: "6px 0 2px" }}>
                Executive Customer Intelligence Summary
              </h1>
              <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                Leadership Decision Briefing · Active Data: <strong>{data.dataset.name}</strong> ({data.dataset.rowCount.toLocaleString()} records)
              </p>
            </div>

            {/* 1. Executive Summary & Scale */}
            <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "10px", border: "1px solid #e2e8f0", marginBottom: "20px" }}>
              <h3 style={{ margin: "0 0 6px", fontSize: "14px", color: "#0f172a", fontWeight: 800 }}>1. Overall Customer Situation</h3>
              <p style={{ margin: "0 0 12px", fontSize: "13px", fontWeight: 700, color: "#334155", lineHeight: 1.5 }}>
                {brief?.summary.statusHeadline}
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "10px", borderTop: "1px solid #e2e8f0", paddingTop: "10px" }}>
                <div>
                  <span style={{ fontSize: "10px", color: "#64748b" }}>Total Customers</span>
                  <strong style={{ fontSize: "14px", display: "block" }}>{formatValue(analytics.totalCustomers)}</strong>
                </div>
                {analytics.churnRate !== null && analytics.churnRate !== undefined ? (
                  <>
                    <div>
                      <span style={{ fontSize: "10px", color: "#64748b" }}>Customers Who Left</span>
                      <strong style={{ fontSize: "14px", display: "block", color: "#dc2626" }}>{formatPercent(analytics.churnRate)}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: "10px", color: "#64748b" }}>Group Most Affected</span>
                      <strong style={{ fontSize: "13px", display: "block" }}>{brief?.summary.primaryProblemConcentration || "Identified groups"}</strong>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span style={{ fontSize: "10px", color: "#64748b" }}>Customer Groups</span>
                      <strong style={{ fontSize: "14px", display: "block", color: "#6d28d9" }}>{cohorts.length}</strong>
                    </div>
                    <div>
                      <span style={{ fontSize: "10px", color: "#64748b" }}>Report Focus</span>
                      <strong style={{ fontSize: "13px", display: "block" }}>Commercial Revenue &amp; Groups</strong>
                    </div>
                  </>
                )}
                <div>
                  <span style={{ fontSize: "10px", color: "#64748b" }}>Total Recorded Revenue</span>
                  <strong style={{ fontSize: "14px", display: "block" }}>{formatCurrency(analytics.totalRevenue)}</strong>
                </div>
              </div>
            </div>

            {/* 2. What Matters Most: Top 3 Findings */}
            <div style={{ marginBottom: "20px" }}>
              <h3 style={{ margin: "0 0 10px", fontSize: "14px", color: "#0f172a", fontWeight: 800 }}>2. Key Findings</h3>
              <div style={{ display: "grid", gap: "10px" }}>
                {brief?.findings && brief.findings.length > 0 ? brief.findings.map((f: any) => (
                  <div key={f.id} style={{ padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                      <strong style={{ fontSize: "13px", color: "#0f172a" }}>Finding #{f.rank}: {f.headline}</strong>
                      <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "4px", background: "#dcfce7", color: "#15803d", fontWeight: 800 }}>Supported by data</span>
                    </div>
                    <p style={{ margin: "2px 0 6px", fontSize: "11.5px", color: "#475569" }}>{f.businessImplication}</p>
                    <div style={{ fontSize: "10.5px", color: "#64748b", background: "#f8fafc", padding: "6px 8px", borderRadius: "4px" }}>
                      <strong>Summary: </strong>{f.ranking_rationale}
                    </div>
                  </div>
                )) : (
                  <div style={{ padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff", fontSize: "12px", color: "#64748b" }}>
                    No concentrated loss findings apply to this dataset. Review Customer Groups in Tier 2 for revenue and customer distribution.
                  </div>
                )}
              </div>
            </div>

            {/* 3. Recommended Management Decisions */}
            <div style={{ marginBottom: "20px" }}>
              <h3 style={{ margin: "0 0 10px", fontSize: "14px", color: "#0f172a", fontWeight: 800 }}>3. Recommended Actions</h3>
              <div style={{ display: "grid", gap: "10px" }}>
                {brief?.recommendedActions && brief.recommendedActions.length > 0 ? brief.recommendedActions.map((action: any, idx: number) => (
                  <div key={idx} style={{ padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                      <strong style={{ fontSize: "13px", color: "#0f172a" }}>Action #{idx + 1}: {action.title}</strong>
                      <span style={{ fontSize: "10px", padding: "2px 8px", borderRadius: "4px", background: action.actionClassification === "Experimental" ? "#fef3c7" : "#e0f2fe", color: action.actionClassification === "Experimental" ? "#92400e" : "#0369a1", fontWeight: 800 }}>
                        {action.actionClassification === "Experimental" ? "Small Test Group" : "Direct Action"}
                      </span>
                    </div>
                    <p style={{ margin: "0 0 4px", fontSize: "11px", color: "#334155" }}>
                      <strong>Expected Outcome: </strong>{action.interventionHypothesis}
                    </p>
                    <p style={{ margin: "0", fontSize: "11px", color: "#64748b" }}>
                      <strong>How to Measure: </strong>{action.measurementPlan?.primaryMetric ?? action.measurement} (Timeframe: {action.measurementPlan?.evaluationWindow ?? "60-90 days"})
                    </p>
                  </div>
                )) : (
                  <div style={{ padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff", fontSize: "12px", color: "#64748b" }}>
                    Use the Actions workspace to create custom outreach or loyalty actions for any customer group.
                  </div>
                )}
              </div>
            </div>

            {/* 4. Limitations & Unknowns */}
            <div>
              <h3 style={{ margin: "0 0 10px", fontSize: "14px", color: "#0f172a", fontWeight: 800 }}>4. Data Limitations (What We Cannot Conclude Yet)</h3>
              <div style={{ display: "grid", gap: "8px" }}>
                {brief?.knowledgeGaps.map((gap: any, i: number) => (
                  <div key={i} style={{ padding: "10px 12px", borderRadius: "6px", background: "#fffbeb", border: "1px solid #fef3c7", fontSize: "11px" }}>
                    <strong style={{ color: "#92400e" }}>{gap.area}: </strong>
                    <span style={{ color: "#78350f" }}>{gap.businessImpact}</span>
                    <span style={{ display: "block", marginTop: "2px", color: "#6246ea", fontWeight: 700 }}>
                      Unlock via: {gap.actionToEnable}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </article>
        )}

        {/* TIER 2: Evidence & Cohort Breakdown */}
        {activeTier === 2 && (
          <article className="workspace-surface" style={{ padding: "24px" }}>
            <div style={{ borderBottom: "2px solid #0f172a", paddingBottom: "14px", marginBottom: "18px" }}>
              <span style={{ fontSize: "10px", fontWeight: 900, background: "#0f172a", color: "#ffffff", padding: "2px 8px", borderRadius: "4px", letterSpacing: "0.06em" }}>
                TIER 2 · EVIDENCE &amp; COHORT ANALYSIS
              </span>
              <h1 style={{ fontSize: "20px", fontWeight: 900, color: "#0f172a", margin: "6px 0 2px" }}>
                Cohort Performance, Disproportionate Impact &amp; Statistical Significance
              </h1>
              <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                Detailed cross-sectional breakdown evaluated against the {formatPercent(analytics.churnRate)} portfolio baseline with Benjamini-Hochberg FDR control.
              </p>
            </div>

            <div className="workspace-table-wrap">
              <table className="workspace-table">
                <thead>
                  <tr>
                    <th>Cohort</th>
                    <th>Accounts</th>
                    <th>Observed Churn</th>
                    <th>Absolute Delta</th>
                    <th>Relative Risk</th>
                    <th>Problem Share</th>
                    <th>Recorded Spend</th>
                    <th>Validation</th>
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((seg: any) => {
                    const isElevated = (seg.churnRate ?? 0) > (analytics.churnRate ?? 0);
                    const absDelta = Math.abs(seg.churnRateDelta ?? 0);

                    return (
                      <tr key={seg.name}>
                        <td>
                          <strong>{seg.name}</strong>
                          <span>Mapped dimension</span>
                        </td>
                        <td>
                          <strong>{formatValue(seg.customers)}</strong>
                          <span>{formatPercent(seg.populationShare)} of total</span>
                        </td>
                        <td>
                          <strong style={{ color: isElevated ? "#dc2626" : "#16a34a" }}>
                            {formatPercent(seg.churnRate)}
                          </strong>
                          <span>{formatValue(seg.churnedCustomers)} accounts</span>
                        </td>
                        <td>
                          <span style={{ fontWeight: 700, color: isElevated ? "#dc2626" : "#16a34a" }}>
                            {isElevated ? `+${absDelta.toFixed(1)} pp` : `-${absDelta.toFixed(1)} pp`}
                          </span>
                        </td>
                        <td>
                          <strong style={{ color: (seg.relativeRisk ?? 1) >= 1.15 ? "#dc2626" : "#16a34a" }}>
                            {seg.relativeRisk ? `${seg.relativeRisk.toFixed(2)}x` : "—"}
                          </strong>
                        </td>
                        <td>
                          <strong>{seg.churnConcentration !== null && seg.churnConcentration !== undefined ? `${seg.churnConcentration.toFixed(1)}%` : "—"}</strong>
                        </td>
                        <td>{formatCurrency(seg.revenue)}</td>
                        <td>
                          {seg.isStatisticallySignificant ? (
                            <span style={{ color: "#16a34a", fontSize: "10px", fontWeight: 700 }}>
                              ✓ FDR Sig (p &lt; 0.05)
                            </span>
                          ) : (
                            <span style={{ color: "#94a3b8", fontSize: "10px" }}>
                              Non-significant
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>
        )}

        {/* TIER 3: Appendix & Audit Trail */}
        {activeTier === 3 && (
          <article className="workspace-surface" style={{ padding: "24px" }}>
            <div style={{ borderBottom: "2px solid #0f172a", paddingBottom: "14px", marginBottom: "18px" }}>
              <span style={{ fontSize: "10px", fontWeight: 900, background: "#0f172a", color: "#ffffff", padding: "2px 8px", borderRadius: "4px", letterSpacing: "0.06em" }}>
                TIER 3 · APPENDIX &amp; AUDIT TRAIL
              </span>
              <h1 style={{ fontSize: "20px", fontWeight: 900, color: "#0f172a", margin: "6px 0 2px" }}>
                Canonical Metric Contracts &amp; Methodology Specification
              </h1>
              <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                Formal definitions, source fields, numerators, denominators, and boundary conditions ensuring complete transparency.
              </p>
            </div>

            {/* 9-Point Finding Eligibility Gate Specification */}
            <div style={{ background: "#f8fafc", padding: "14px 16px", borderRadius: "8px", border: "1px solid #e2e8f0", marginBottom: "18px" }}>
              <strong style={{ fontSize: "13px", color: "#0f172a" }}>9-Point Finding Eligibility Gate Specification:</strong>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "8px", marginTop: "10px", fontSize: "11px", color: "#475569" }}>
                <div>1. <strong>Data Validity:</strong> Mapped fields exist with valid semantic types.</div>
                <div>2. <strong>Population Validity:</strong> Cohort sample N ≥ 30 accounts.</div>
                <div>3. <strong>Comparison Baseline:</strong> Compared to portfolio baseline (N ≥ 30).</div>
                <div>4. <strong>Statistical Validity:</strong> Chi-Square 2×2 test with FDR BH q &lt; 0.05.</div>
                <div>5. <strong>Materiality:</strong> Absolute delta ≥ 3.0 pp OR RR ≥ 1.15 / ≤ 0.85.</div>
                <div>6. <strong>Stability:</strong> Sample not driven by single outliers or tiny clusters.</div>
                <div>7. <strong>Business Relevance:</strong> Pop share ≥ 5% OR charges share ≥ 5%.</div>
                <div>8. <strong>Interpretive Safety:</strong> Strictly observational; no causal claims.</div>
                <div>9. <strong>Actionability:</strong> Plausible business action / test exists.</div>
              </div>
            </div>

            {/* Predictive Model Governance Audit */}
            {analytics.predictiveModel && (
              <div style={{ background: "#f8fafc", padding: "16px", borderRadius: "8px", border: "1px solid #e2e8f0", marginBottom: "20px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "6px" }}>
                  <h4 style={{ margin: 0, fontSize: "13px", fontWeight: 800, color: "#0f172a" }}>
                    Predictive Model Governance Certification Audit
                  </h4>
                  <span style={{ 
                    fontSize: "10.5px", 
                    fontWeight: 900, 
                    padding: "3px 10px", 
                    borderRadius: "4px", 
                    background: analytics.predictiveModel.certificationStatus === "CERTIFIED" ? "#dcfce7" : "#fee2e2", 
                    color: analytics.predictiveModel.certificationStatus === "CERTIFIED" ? "#15803d" : "#dc2626" 
                  }}>
                    STATUS: {analytics.predictiveModel.certificationStatus}
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "10px", marginBottom: "12px" }}>
                  <div style={{ background: "#ffffff", padding: "8px 10px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Test ROC-AUC</span>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{analytics.predictiveModel.evaluationMetrics?.rocAuc?.toFixed(3) ?? "—"}</strong>
                  </div>
                  <div style={{ background: "#ffffff", padding: "8px 10px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>PR-AUC</span>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{analytics.predictiveModel.evaluationMetrics?.prAuc?.toFixed(3) ?? "—"}</strong>
                  </div>
                  <div style={{ background: "#ffffff", padding: "8px 10px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Brier Score</span>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{analytics.predictiveModel.evaluationMetrics?.brierScore?.toFixed(3) ?? "—"}</strong>
                  </div>
                  <div style={{ background: "#ffffff", padding: "8px 10px", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Approved Features</span>
                    <strong style={{ fontSize: "13px", color: "#16a34a" }}>{analytics.predictiveModel.featureAudit?.approvedFeatures?.length ?? 0} approved</strong>
                  </div>
                </div>
                {analytics.predictiveModel.diagnosticGates && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "6px", fontSize: "11px" }}>
                    {analytics.predictiveModel.diagnosticGates.map((gate: any) => (
                      <div key={gate.gateId} style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <span style={{ color: gate.passed ? "#16a34a" : "#dc2626", fontWeight: 700 }}>{gate.passed ? "✓" : "✗"}</span>
                        <span>{gate.name}: <strong>{gate.status}</strong></span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Metric Contracts Grid */}
            <h3 style={{ fontSize: "14px", fontWeight: 800, color: "#0f172a", margin: "0 0 12px" }}>Canonical Metric Contracts</h3>
            <div style={{ display: "grid", gap: "12px" }}>
              {Object.entries(metrics).map(([key, metric]: [string, any]) => metric ? (
                <div key={key} style={{ padding: "14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{metric.display_name}</strong>
                    <span style={{ fontSize: "9.5px", padding: "2px 8px", borderRadius: "4px", background: "#f1f5f9", fontWeight: 800 }}>
                      {metric.evidence_type} · {metric.availability}
                    </span>
                  </div>
                  <p style={{ margin: "2px 0 6px", fontSize: "11px", color: "#475569" }}>{metric.definition}</p>
                  <code style={{ display: "block", fontSize: "10.5px", color: "#6246ea", background: "#f8fafc", padding: "4px 8px", borderRadius: "4px", marginBottom: "6px" }}>
                    Formula: {metric.calculation_definition}
                  </code>
                  <div style={{ display: "flex", gap: "16px", fontSize: "10.5px", color: "#64748b", flexWrap: "wrap" }}>
                    <span>Source Fields: <strong>{metric.source_fields?.length ? metric.source_fields.join(", ") : "None"}</strong></span>
                    <span>Population: <strong>{metric.population_definition}</strong></span>
                    {metric.denominator !== null && metric.denominator !== undefined && (
                      <span>Denominator: <strong>{metric.denominator}</strong></span>
                    )}
                  </div>
                </div>
              ) : null)}
            </div>
          </article>
        )}
      </section>
    </VeloraShell>
  );
}
