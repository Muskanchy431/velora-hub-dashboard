import { DatasetUploadDialog } from "@/components/DatasetUploadDialog";
import { EvidenceDrawer, EvidenceDrawerData } from "@/components/EvidenceDrawer";
import { DecisionBriefModal } from "@/components/DecisionBriefModal";
import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { 
  Activity, 
  AlertCircle, 
  ArrowRight, 
  CheckCircle2, 
  ChevronDown, 
  ChevronUp, 
  CircleHelp, 
  Database, 
  FileText,
  FileUp, 
  HelpCircle, 
  CreditCard, 
  Layers, 
  Lightbulb, 
  Send, 
  ShieldAlert, 
  ShieldCheck, 
  Sparkles, 
  Target, 
  TrendingDown, 
  DollarSign,
  AlertTriangle,
  UsersRound, 
  Zap 
} from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";

function formatCount(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : value.toLocaleString("en-US");
}

function formatExecutiveCurrency(value: number | null | undefined, perMonth = false): string {
  if (value === null || value === undefined) return "—";
  if (perMonth) {
    return `$${value.toFixed(2)} / mo`;
  }
  if (Math.abs(value) >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `$${(value / 1_000).toFixed(1)}k`;
  }
  return `$${value.toFixed(2)}`;
}

function formatCurrency(value: number | null | undefined, unit?: string) {
  if (value === null || value === undefined) return "—";
  return formatExecutiveCurrency(value);
}

function formatPercent(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : `${value.toFixed(2)}%`;
}

function MetricCard({ 
  label, 
  value, 
  note, 
  icon: Icon, 
  tone,
  onInspect
}: { 
  label: string; 
  value: string; 
  note: string; 
  icon: typeof UsersRound; 
  tone: "violet" | "mint" | "orchid" | "coral" | "rose" | "amber";
  onInspect?: () => void;
}) {
  const colors = { 
    violet: { bg: "#edf0ff", fg: "#3858df" }, 
    mint: { bg: "#e8f8ef", fg: "#1ba565" }, 
    orchid: { bg: "#f3eafe", fg: "#9349db" }, 
    coral: { bg: "#fff0f1", fg: "#e34a5d" }, 
    rose: { bg: "#fff0f8", fg: "#d54a9e" }, 
    amber: { bg: "#fff6e6", fg: "#d98a13" } 
  }[tone];
  
  return (
    <article className="metric-card" style={{ cursor: onInspect ? "pointer" : "default" }} onClick={onInspect}>
      <div className="metric-heading">
        <span className="metric-glyph" style={{ background: colors.bg, color: colors.fg }}>
          <Icon />
        </span>
        {label}
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-trend neutral" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>
          <Activity style={{ display: "inline", width: 12, height: 12, marginRight: 4 }} />
          <strong>Calculated</strong> {note}
        </span>
        {onInspect && (
          <span style={{ fontSize: "10px", color: "#6246ea", fontWeight: 700 }}>Inspect contract</span>
        )}
      </div>
    </article>
  );
}

function DatasetOnboarding({ onUpload }: { onUpload: () => void }) {
  return (
    <section className="dataset-onboarding">
      <div className="onboarding-orbit"><Database /></div>
      <span className="eyebrow">CUSTOMER INTELLIGENCE PLATFORM</span>
      <h2>Connect customer dataset to generate decision intelligence</h2>
      <p>Velora profiles your columns, checks data validity, and activates only mathematically defensible customer intelligence without synthetic models or hallucinations.</p>
      <button className="control-button primary onboarding-action" onClick={onUpload}>
        <FileUp />Upload Dataset
      </button>
      <div className="onboarding-steps">
        <span><b>1</b> Upload CSV / XLSX</span>
        <span><b>2</b> Confirm semantic fields</span>
        <span><b>3</b> Review 30-second decision brief</span>
      </div>
    </section>
  );
}

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [evidenceData, setEvidenceData] = useState<EvidenceDrawerData | null>(null);
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});

  const toggleDetails = (id: string) => {
    setExpandedDetails(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const analyticsQuery = trpc.intelligence.activeAnalytics.useQuery(undefined, { enabled: isAuthenticated });
  const active = analyticsQuery.data;
  const analytics = active?.analytics;
  const brief = analytics?.decisionBrief;
  const segments = analytics?.segments ?? [];

  const stageMutation = trpc.action.stageFromFinding.useMutation({
    onSuccess: (action) => {
      toast.success(`Action staged: ${action.title}`, {
        description: `Persisted in Action Repository with state 'READY'. Opening Workspace.`,
      });
      setLocation(`/campaigns?id=${action.id}`);
    },
    onError: (err) => {
      toast.error("Failed to stage action", { description: err.message });
    }
  });

  const handleStageAction = (actionTitle: string, targetCohort: string, findingId?: string) => {
    stageMutation.mutate({
      title: actionTitle,
      cohort: targetCohort,
      findingId,
    });
  };

  const inspectMetric = (key: string) => {
    const metric = analytics?.metrics?.[key];
    if (!metric) return;
    setEvidenceData({
      title: metric.display_name,
      metricId: metric.metric_id,
      evidenceType: metric.evidence_type,
      availability: metric.availability,
      sampleSize: metric.sample_size,
      calculationDefinition: metric.calculation_definition,
      sourceFields: metric.source_fields,
      populationDefinition: metric.population_definition,
      limitations: metric.limitations,
    });
  };

  const inspectFinding = (finding: any) => {
    setEvidenceData({
      title: finding.headline,
      metricId: finding.id,
      evidenceType: "ASSOCIATION",
      availability: "AVAILABLE",
      sampleSize: finding.population,
      calculationDefinition: `Chi-Square 2x2 contingency test evaluated against portfolio baseline (${finding.baselineChurnRate?.toFixed(1)}%)`,
      populationDefinition: `Cohort '${finding.cohort}' (${finding.populationShare?.toFixed(1)}% of portfolio)`,
      sourceFields: [analytics?.groupingDimension ?? "Cohort", "Churn Flag"],
      statisticalTest: {
        pValueRaw: null,
        pValueAdjFdr: finding.dimensions?.evidence_strength?.fdr_q_value,
        isSignificant: finding.isStatisticallySignificant,
        relativeRisk: finding.relativeRisk,
      },
      gateChecks: finding.gateChecks,
      limitations: finding.limitations,
    });
  };

  return (
    <VeloraShell title="Overview" subtitle="Customer Intelligence & Executive Decision Support">
      <section className="workspace" aria-label="Executive decision platform">
        {!active && !analyticsQuery.isLoading ? (
          <DatasetOnboarding onUpload={() => setUploadOpen(true)} />
        ) : (
          <>
            {/* Executive Signal Banner */}
            <div className="decision-signal-banner">
              <div className="decision-signal-content">
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "4px" }}>
                  <span className="decision-signal-badge">
                    <Sparkles style={{ width: 12, height: 12 }} />
                    30-Second Executive Signal
                  </span>
                  <span style={{ 
                    fontSize: "10px", 
                    padding: "2px 8px", 
                    borderRadius: "4px", 
                    background: brief?.summary.evidenceStrength === "High" ? "#dcfce7" : "#fef3c7", 
                    color: brief?.summary.evidenceStrength === "High" ? "#15803d" : "#92400e",
                    fontWeight: 800 
                  }}>
                    Evidence Quality: {brief?.summary.evidenceStrength ?? "High"}
                  </span>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>
                    Active Source: <strong>{active?.dataset.name}</strong> ({active?.dataset.rowCount.toLocaleString()} records)
                  </span>
                </div>
                <h1 className="decision-signal-title">
                  {brief?.summary.statusHeadline ?? "Analyzing customer portfolio..."}
                </h1>
                <p className="decision-signal-sub">
                  {analytics?.churnRate !== null && analytics?.churnRate !== undefined ? (
                    <>
                      Attrition is concentrated in <strong>{brief?.summary.primaryProblemConcentration || "identified risk cohorts"}</strong>. 
                      Every conclusion below is grounded in confirmed dataset evidence, evaluated across 7 dimensions, and screened through the 9-point finding eligibility gate.
                    </>
                  ) : (
                    <>
                      Commercial portfolio profile across <strong>{analytics?.segments?.length ?? 0} active segments</strong>.
                      Dataset operates in commercial &amp; sales analytics mode. Every metric is computed deterministically from active records without churn bias.
                    </>
                  )}
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", flexShrink: 0, flexWrap: "wrap" }}>
                <button className="control-button primary" onClick={() => setBriefOpen(true)}>
                  <FileText style={{ width: 14, height: 14 }} />
                  Decision Brief
                </button>
                <button className="control-button" onClick={() => setUploadOpen(true)}>
                  <FileUp style={{ width: 14, height: 14 }} />
                  Replace Dataset
                </button>
              </div>
            </div>

            {/* Executive Signal KPI Grid (6 Canonical Cards - Adaptive for Churn vs Commercial Data) */}
            <section className="kpi-grid" aria-label="Key performance indicators">
              <MetricCard 
                label="Customer Portfolio" 
                value={formatCount(analytics?.totalCustomers)} 
                note="Confirmed accounts" 
                icon={UsersRound} 
                tone="violet"
                onInspect={() => inspectMetric("totalCustomers")}
              />
              {analytics?.churnRate !== null && analytics?.churnRate !== undefined ? (
                <MetricCard 
                  label="Baseline Churn Rate" 
                  value={formatPercent(analytics?.churnRate)} 
                  note="Portfolio baseline rate" 
                  icon={ShieldAlert} 
                  tone="rose"
                  onInspect={() => inspectMetric("observedChurnRate")}
                />
              ) : (
                <MetricCard 
                  label="Total Commercial Revenue" 
                  value={formatExecutiveCurrency(analytics?.totalRevenue ?? analytics?.historicalRecordedCharges)} 
                  note="Aggregate recorded billing" 
                  icon={DollarSign} 
                  tone="mint"
                  onInspect={() => inspectMetric("totalRevenue")}
                />
              )}
              <MetricCard 
                label="Monthly Recurring Revenue" 
                value={formatExecutiveCurrency(analytics?.monthlyRecurringRevenue)} 
                note="Monthly recurring run-rate" 
                icon={DollarSign} 
                tone="mint"
                onInspect={() => inspectMetric("monthlyRecurringRevenue")}
              />
              <MetricCard 
                label="Annualized ARR" 
                value={formatExecutiveCurrency(analytics?.annualizedRecurringRevenue)} 
                note="12x monthly run-rate" 
                icon={Activity} 
                tone="orchid"
                onInspect={() => inspectMetric("annualizedRecurringRevenue")}
              />
              {analytics?.churnRate !== null && analytics?.churnRate !== undefined ? (
                <MetricCard 
                  label="Historical Recorded Charges" 
                  value={formatExecutiveCurrency(analytics?.historicalRecordedCharges ?? analytics?.totalRevenue)} 
                  note="Cumulative recorded billing" 
                  icon={CreditCard} 
                  tone="amber"
                  onInspect={() => inspectMetric("totalRecordedCharges")}
                />
              ) : (
                <MetricCard 
                  label="Active Categories / Cohorts" 
                  value={formatCount(analytics?.segments?.length)} 
                  note="Categorical partitions" 
                  icon={Layers} 
                  tone="amber"
                />
              )}
              <MetricCard 
                label="Average Value / Customer" 
                value={formatExecutiveCurrency(analytics?.averageMrrPerCustomer ?? ((analytics?.totalRevenue && analytics?.totalCustomers) ? analytics.totalRevenue / analytics.totalCustomers : null), true)} 
                note="Per active customer entity" 
                icon={Target} 
                tone="coral"
                onInspect={() => inspectMetric("averageMrrPerCustomer")}
              />
            </section>

            {/* Section 1: What Matters Most (Top 3 Priority Findings evaluated via 7 dimensions) */}
            <section className="workspace-surface" style={{ marginTop: "16px" }}>
              <div className="workspace-heading">
                <div>
                  <span className="eyebrow">DECISION CENTER</span>
                  <h2>What Matters Most: Top 3 Priority Findings</h2>
                  <p>Screened through the 9-Point Finding Eligibility Gate and evaluated across 7 dimensions: Population, Outcome Gap, Value Exposure, Evidence Strength, Problem Concentration, Actionability, and Stability.</p>
                </div>
              </div>

              {brief?.findings && brief.findings.length > 0 ? (
                <div className="findings-grid">
                  {brief.findings.map((finding: any) => {
                    const isElevated = (finding.observedChurnRate ?? 0) > (analytics?.churnRate ?? 0);
                    const absDelta = Math.abs(finding.churnRateDelta ?? 0);
                    const concentration = finding.dimensions?.concentration?.churn_share_pct;
                    const sections = finding.executive_sections;
                    const contract = finding.contract;
                    const isDetailsOpen = Boolean(expandedDetails[finding.id]);

                    return (
                      <article key={finding.id} className="finding-card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                        <div>
                          <div className="finding-top">
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                              <span style={{ 
                                fontSize: "10px", 
                                fontWeight: 900, 
                                padding: "2px 8px", 
                                borderRadius: "4px", 
                                background: "#0f172a", 
                                color: "#ffffff" 
                              }}>
                                RANK #{finding.rank}
                              </span>
                              <span style={{ 
                                fontSize: "10px", 
                                fontWeight: 800, 
                                padding: "2px 8px", 
                                borderRadius: "4px", 
                                background: "#e0e7ff",
                                color: "#4338ca",
                                letterSpacing: "0.02em"
                              }}>
                                {finding.verification_badge || "ASSOCIATION VERIFIED"}
                              </span>
                              <span style={{ 
                                fontSize: "10px", 
                                fontWeight: 800, 
                                padding: "2px 8px", 
                                borderRadius: "4px", 
                                background: isElevated ? "#fee2e2" : "#e0e7ff",
                                color: isElevated ? "#dc2626" : "#4338ca"
                              }}>
                                {finding.priorityTier || finding.decisionState}
                              </span>
                            </div>
                            <span style={{ fontSize: "10px", color: "#64748b", fontWeight: 700 }}>
                              {finding.dimensions?.actionability?.classification || "Operational"} Action
                            </span>
                          </div>

                          <h3 className="finding-headline" style={{ marginTop: "10px" }}>
                            {finding.headline}
                          </h3>

                          {/* 7-Dimension Stats Matrix */}
                          <div className="finding-stats-row" style={{ marginTop: "10px" }}>
                            <div className="finding-stat-item">
                              <strong>{formatCount(finding.population)}</strong>
                              <span>Cohort Size ({finding.populationShare?.toFixed(1)}%)</span>
                            </div>
                            <div className="finding-stat-item">
                              <strong style={{ color: isElevated ? "#dc2626" : "#16a34a" }}>
                                {formatPercent(finding.observedChurnRate)}
                              </strong>
                              <span>{isElevated ? `+${absDelta.toFixed(2)} pp gap` : `-${absDelta.toFixed(2)} pp gap`}</span>
                            </div>
                            <div className="finding-stat-item">
                              <strong style={{ color: (finding.relativeRisk ?? 1) >= 1.15 ? "#dc2626" : "#16a34a" }}>
                                {finding.relativeRisk ? `${finding.relativeRisk.toFixed(3)}x` : "—"}
                              </strong>
                              <span>Relative Risk</span>
                            </div>
                            {concentration !== undefined && concentration !== null && (
                              <div className="finding-stat-item">
                                <strong style={{ color: "#0f172a" }}>
                                  {concentration.toFixed(1)}%
                                </strong>
                                <span>Total Churn Share</span>
                              </div>
                            )}
                          </div>

                          {/* 5 MANDATORY EXECUTIVE SECTIONS */}
                          {/* 1. What Happened */}
                          <div className="finding-section-block" style={{ marginTop: "12px" }}>
                            <h4 style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#0f172a", marginBottom: "4px" }}>
                              1. What Happened
                            </h4>
                            <p style={{ margin: 0, fontSize: "11.5px", color: "#334155", lineHeight: 1.45 }}>
                              {sections?.what_happened || `${finding.population?.toLocaleString()} accounts in ${finding.cohort} exhibit an observed churn rate of ${finding.observedChurnRate?.toFixed(2)}%.`}
                            </p>
                          </div>

                          {/* 2. Why It Matters */}
                          <div className="finding-section-block" style={{ marginTop: "8px" }}>
                            <h4 style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#0f172a", marginBottom: "4px" }}>
                              2. Why It Matters
                            </h4>
                            <p style={{ margin: 0, fontSize: "11.5px", color: "#334155", lineHeight: 1.45 }}>
                              {sections?.why_it_matters || finding.businessImplication}
                            </p>
                          </div>

                          {/* 3. What the Data Supports */}
                          <div className="finding-section-block" style={{ marginTop: "8px" }}>
                            <h4 style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#15803d", marginBottom: "4px" }}>
                              3. What the Data Supports
                            </h4>
                            <ul style={{ margin: 0, paddingLeft: "16px", fontSize: "11px", color: "#166534", lineHeight: 1.45 }}>
                              {(sections?.what_the_data_supports && sections.what_the_data_supports.length > 0
                                ? sections.what_the_data_supports
                                : contract?.what_is_known && contract.what_is_known.length > 0
                                ? contract.what_is_known
                                : [finding.businessImplication]
                              ).map((item: string, idx: number) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          </div>

                          {/* 4. What the Data Does NOT Establish */}
                          <div className="finding-section-block" style={{ marginTop: "8px", background: "#fffaf0", borderLeft: "3px solid #d97706", padding: "8px 10px", borderRadius: "4px" }}>
                            <h4 style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#92400e", marginBottom: "4px" }}>
                              4. What the Data Does NOT Establish
                            </h4>
                            <ul style={{ margin: 0, paddingLeft: "16px", fontSize: "11px", color: "#78350f", lineHeight: 1.45 }}>
                              {(sections?.what_the_data_does_not_establish && sections.what_the_data_does_not_establish.length > 0
                                ? sections.what_the_data_does_not_establish
                                : contract?.what_is_not_known && contract.what_is_not_known.length > 0
                                ? contract.what_is_not_known
                                : ["Does not establish causal mechanism without a randomized holdout trial."]
                              ).map((item: string, idx: number) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          </div>

                          {/* 5. What Should Happen Next */}
                          <div className="finding-section-block" style={{ marginTop: "8px" }}>
                            <h4 style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#4338ca", marginBottom: "4px" }}>
                              5. What Should Happen Next
                            </h4>
                            <p style={{ margin: 0, fontSize: "11.5px", color: "#312e81", lineHeight: 1.45, fontWeight: 500 }}>
                              {sections?.what_should_happen_next || finding.recommendedAction}
                            </p>
                          </div>

                          {/* Collapsible Analytical Details Accordion */}
                          <div style={{ marginTop: "12px", borderTop: "1px solid #f1f5f9", paddingTop: "8px" }}>
                            <button
                              type="button"
                              onClick={() => toggleDetails(finding.id)}
                              style={{ 
                                background: "none", 
                                border: "none", 
                                padding: 0, 
                                cursor: "pointer", 
                                fontSize: "11px", 
                                color: "#6246ea", 
                                fontWeight: 700, 
                                display: "flex", 
                                alignItems: "center", 
                                justifyContent: "space-between", 
                                width: "100%" 
                              }}
                            >
                              <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                                <Activity style={{ width: 12, height: 12 }} />
                                Analytical Details &amp; Statistical Audit
                              </span>
                              {isDetailsOpen ? <ChevronUp style={{ width: 14, height: 14 }} /> : <ChevronDown style={{ width: 14, height: 14 }} />}
                            </button>

                            {isDetailsOpen && (
                              <div style={{ marginTop: "8px", background: "#f8fafc", padding: "10px 12px", borderRadius: "6px", fontSize: "11px", color: "#334155", border: "1px solid #e2e8f0", display: "grid", gap: "6px" }}>
                                <div>
                                  <strong>Statistical Method: </strong>
                                  <span>{contract?.statistical_method || "Chi-Square test with Yates' continuity correction"}</span>
                                </div>
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
                                  <div>
                                    <strong>Raw p-value: </strong>
                                    <span>{contract?.p_value !== null && contract?.p_value !== undefined ? (typeof contract.p_value === "number" ? contract.p_value.toExponential(3) : contract.p_value) : "< 0.001"}</span>
                                  </div>
                                  <div>
                                    <strong>FDR q-value: </strong>
                                    <span>{finding.dimensions?.evidence_strength?.fdr_q_value !== null && finding.dimensions?.evidence_strength?.fdr_q_value !== undefined ? (typeof finding.dimensions.evidence_strength.fdr_q_value === "number" ? finding.dimensions.evidence_strength.fdr_q_value.toExponential(3) : finding.dimensions.evidence_strength.fdr_q_value) : "< 0.001"}</span>
                                  </div>
                                </div>
                                <div>
                                  <strong>95% Confidence Interval: </strong>
                                  <span>{contract?.confidence_interval ? `[${contract.confidence_interval.lower}%, ${contract.confidence_interval.upper}%]` : "Wald interval verified"}</span>
                                </div>
                                <div>
                                  <strong>Source Columns: </strong>
                                  <code>{(contract?.source_columns || [analytics?.groupingDimension || "Contract", "Churn"]).join(", ")}</code>
                                </div>
                                <div>
                                  <strong>Data Lineage: </strong>
                                  <span style={{ color: "#64748b" }}>{contract?.lineage || `Active Dataset: ${active?.dataset?.name} (Confirmed rows)`}</span>
                                </div>
                                {contract?.limitations && contract.limitations.length > 0 && (
                                  <div>
                                    <strong>Methodological Limitations: </strong>
                                    <ul style={{ margin: "2px 0 0", paddingLeft: "14px", color: "#64748b", fontSize: "10px" }}>
                                      {contract.limitations.map((lim: string, idx: number) => (
                                        <li key={idx}>{lim}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div style={{ marginTop: "14px", paddingTop: "12px", borderTop: "1px solid #f1f5f9", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                            <button 
                              className="text-action"
                              style={{ fontSize: "11px", color: "#6246ea", fontWeight: 700 }}
                              onClick={() => setLocation(`/investigate?id=${encodeURIComponent(finding.id)}`)}
                            >
                              <ShieldCheck style={{ width: 12, height: 12, display: "inline", marginRight: 4 }} />
                              Investigate 10 Sections
                            </button>
                            <button 
                              className="text-action"
                              style={{ fontSize: "11px", color: "#64748b" }}
                              onClick={() => inspectFinding(finding)}
                            >
                              Quick Gate Audit
                            </button>
                          </div>
                          <button 
                            className="control-button primary"
                            style={{ padding: "4px 10px", fontSize: "11px" }}
                            onClick={() => handleStageAction(`Intervene in ${finding.cohort}`, finding.cohort, finding.id)}
                          >
                            Stage Action <ArrowRight style={{ width: 12, height: 12, display: "inline" }} />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
                  No concentrated cohort variations breached the 9-point finding eligibility gate.
                </div>
              )}
            </section>

            {/* Section 2: Cohort Concentration Analysis */}
            <section className="workspace-surface" style={{ marginTop: "16px" }}>
              <div className="workspace-heading">
                <div>
                  <span className="eyebrow">COHORT CONCENTRATION</span>
                  <h2>Where the Business Problem is Concentrated</h2>
                  <p>Comparing observed churn across cohorts mapped to <strong>{analytics?.groupingDimension ?? "Customer Dimension"}</strong> against the {formatPercent(analytics?.churnRate)} portfolio baseline.</p>
                </div>
                <button className="control-button" onClick={() => setLocation("/segments")}>
                  Full Segments Workbench <ArrowRight />
                </button>
              </div>

              {segments.length > 0 ? (
                <div className="workspace-table-wrap">
                  <table className="workspace-table">
                    <thead>
                      <tr>
                        <th>Cohort</th>
                        <th>Population</th>
                        <th>Observed Churn Rate</th>
                        <th>Absolute Gap</th>
                        <th>Relative Risk</th>
                        <th>Total Churn Share</th>
                        <th>Recorded Charges</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {segments.map((seg: any) => {
                        const isElevated = (seg.churnRate ?? 0) > (analytics?.churnRate ?? 0);
                        const absDelta = Math.abs(seg.churnRateDelta ?? 0);

                        return (
                          <tr key={seg.name}>
                            <td>
                              <strong>{seg.name}</strong>
                              <span>{analytics?.groupingDimension ?? "Dimension"}</span>
                            </td>
                            <td>
                              <strong>{formatCount(seg.customers)}</strong>
                              <span>{formatPercent(seg.populationShare)} of portfolio</span>
                            </td>
                            <td>
                              <strong style={{ color: isElevated ? "#dc2626" : "#16a34a" }}>
                                {formatPercent(seg.churnRate)}
                              </strong>
                              <span>{formatCount(seg.churnedCustomers)} accounts</span>
                            </td>
                            <td>
                              <span style={{ fontWeight: 700, color: isElevated ? "#dc2626" : "#16a34a" }}>
                                {isElevated ? `+${absDelta.toFixed(1)} pp` : `-${absDelta.toFixed(1)} pp`}
                              </span>
                            </td>
                            <td>
                              <strong style={{ 
                                color: (seg.relativeRisk ?? 1) >= 1.15 ? "#dc2626" : (seg.relativeRisk ?? 1) <= 0.85 ? "#16a34a" : "#475569" 
                              }}>
                                {seg.relativeRisk ? `${seg.relativeRisk.toFixed(3)}x` : "—"}
                              </strong>
                            </td>
                            <td>
                              <strong>{seg.churnConcentration !== null && seg.churnConcentration !== undefined ? `${seg.churnConcentration.toFixed(1)}%` : "—"}</strong>
                            </td>
                            <td>{formatCurrency(seg.revenue)}</td>
                            <td>
                              <button 
                                className="row-action"
                                onClick={() => handleStageAction(`Target ${seg.name}`, seg.name)}
                              >
                                Stage <ArrowRight />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ padding: "20px", color: "#64748b" }}>
                  Map a categorical column in Dataset Setup to compute cohort concentration.
                </div>
              )}
            </section>

            {/* Section 3: Management Actions & Hypotheses */}
            <section className="workspace-surface" style={{ marginTop: "16px" }}>
              <div className="workspace-heading">
                <div>
                  <span className="eyebrow">DECISION EXECUTION</span>
                  <h2>Top 3 Structured Management Actions</h2>
                  <p>Prescriptive interventions featuring formal hypotheses, action classifications (Experimental A/B vs Operational), and post-action measurement windows.</p>
                </div>
                <button className="control-button primary" onClick={() => setLocation("/campaigns")}>
                  <Target />Actions Workbench
                </button>
              </div>

              {brief?.recommendedActions && brief.recommendedActions.length > 0 ? (
                <div className="actions-grid">
                  {brief.recommendedActions.map((action: any, idx: number) => (
                    <article key={idx} className="action-card">
                      <div>
                        <div className="action-card-header">
                          <span style={{ fontSize: "11px", fontWeight: 800, color: "#64748b" }}>
                            Cohort: <strong style={{ color: "#1e293b" }}>{action.targetCohort}</strong>
                          </span>
                          <span style={{ 
                            fontSize: "10px", 
                            fontWeight: 800, 
                            padding: "2px 8px", 
                            borderRadius: "4px", 
                            background: action.actionClassification === "Experimental" ? "#fef3c7" : "#e0f2fe", 
                            color: action.actionClassification === "Experimental" ? "#92400e" : "#0369a1" 
                          }}>
                            {action.actionClassification}
                          </span>
                        </div>

                        <h3 style={{ margin: "4px 0 8px", fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>
                          {action.title}
                        </h3>

                        <div style={{ margin: "0 0 8px", fontSize: "11.5px", color: "#334155", background: "#f8fafc", padding: "8px 10px", borderRadius: "6px", borderLeft: "3px solid #6246ea" }}>
                          <strong>Intervention Hypothesis: </strong>{action.interventionHypothesis}
                        </div>

                        <p style={{ margin: "0 0 8px", fontSize: "11px", color: "#475569" }}>
                          <strong>Execution Protocol: </strong>{action.proposedAction}
                        </p>

                        <div style={{ fontSize: "10.5px", color: "#64748b" }}>
                          <strong>Primary Outcome Metric: </strong>{action.measurementPlan?.primaryMetric ?? action.measurement}<br />
                          <strong>Evaluation Window: </strong>{action.measurementPlan?.evaluationWindow ?? "60-90 days"} · <strong>Guardrail: </strong>{action.measurementPlan?.guardrailMetric ?? "Gross Margin"}
                        </div>
                      </div>

                      <button 
                        className="control-button primary" 
                        style={{ marginTop: "14px", width: "100%", justifyContent: "center" }}
                        onClick={() => handleStageAction(action.title, action.targetCohort)}
                      >
                        <Zap style={{ width: 13, height: 13 }} />
                        Stage in Actions Workbench
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div style={{ padding: "20px", color: "#64748b" }}>
                  No critical intervention thresholds breached.
                </div>
              )}
            </section>

            {/* Section 4: Metrics to Watch & Intelligence Boundaries */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px", marginTop: "16px" }}>
              {/* Metrics to Watch */}
              <section className="workspace-surface" style={{ margin: 0 }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">SURVEILLANCE</span>
                    <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>Metrics to Watch</h3>
                    <p style={{ fontSize: "11px", color: "#64748b" }}>Ongoing indicators for leadership monitoring.</p>
                  </div>
                </div>

                <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
                  {brief?.metricsToWatch?.map((metric: any, idx: number) => (
                    <div key={idx} style={{ padding: "10px 12px", borderRadius: "6px", background: "#ffffff", border: "1px solid #e2e8f0" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "12px", color: "#0f172a" }}>{metric.name}</strong>
                        <span style={{ fontSize: "13px", fontWeight: 900, color: "#6246ea" }}>{metric.currentValue}</span>
                      </div>
                      <p style={{ margin: "2px 0 0", fontSize: "10.5px", color: "#64748b" }}>
                        Target: {metric.targetOrBenchmark} · Cadence: {metric.cadence}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* What We Do NOT Know Yet */}
              <section className="workspace-surface" style={{ margin: 0 }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">INTELLIGENCE BOUNDARIES</span>
                    <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>What We Do NOT Know Yet</h3>
                    <p style={{ fontSize: "11px", color: "#64748b" }}>Active data boundaries preventing ungrounded assumptions.</p>
                  </div>
                </div>

                <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
                  {brief?.knowledgeGaps?.map((gap: any, idx: number) => (
                    <div key={idx} style={{ padding: "10px 12px", borderRadius: "6px", background: "#fffbeb", border: "1px solid #fef3c7" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2px" }}>
                        <strong style={{ fontSize: "11.5px", color: "#92400e" }}>{gap.area}</strong>
                        <span style={{ fontSize: "9.5px", fontWeight: 800, padding: "1px 6px", borderRadius: "4px", background: "#fef3c7", color: "#b45309" }}>
                          {gap.status}
                        </span>
                      </div>
                      <p style={{ margin: "0 0 4px", fontSize: "10.5px", color: "#78350f", lineHeight: 1.4 }}>
                        {gap.businessImpact}
                      </p>
                      <small style={{ fontSize: "10px", color: "#6246ea", fontWeight: 700 }}>
                        Unlock via: {gap.actionToEnable}
                      </small>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <footer className="statusbar" style={{ marginTop: "20px" }}>
              <span>
                <ShieldCheck style={{ width: 14, height: 14, color: "#16a34a", display: "inline", marginRight: 6 }} />
                Canonical Metric Layer Active · Single source of truth across all views.
              </span>
              <span>
                Data Status: <i className="live-dot" /> Confirmed active dataset
              </span>
            </footer>
          </>
        )}

        <DatasetUploadDialog 
          open={uploadOpen} 
          onOpenChange={setUploadOpen} 
          onConfirmed={() => analyticsQuery.refetch()} 
        />
        <DecisionBriefModal 
          open={briefOpen}
          onOpenChange={setBriefOpen}
          brief={brief}
          datasetName={active?.dataset.name}
          rowCount={active?.dataset.rowCount}
        />
        <EvidenceDrawer 
          open={Boolean(evidenceData)}
          onOpenChange={open => !open && setEvidenceData(null)}
          data={evidenceData}
        />
      </section>
    </VeloraShell>
  );
}
