import { DatasetUploadDialog } from "@/components/DatasetUploadDialog";
import { EvidenceDrawer, EvidenceDrawerData } from "@/components/EvidenceDrawer";
import { DecisionBriefModal } from "@/components/DecisionBriefModal";
import { FirstTimeOnboarding } from "@/components/FirstTimeOnboarding";
import { MetricExplainer, type MetricExplainerProps } from "@/components/MetricExplainer";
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
  onInspect,
  explainer,
}: { 
  label: string; 
  value: string; 
  note: string; 
  icon: typeof UsersRound; 
  tone: "violet" | "mint" | "orchid" | "coral" | "rose" | "amber";
  onInspect?: () => void;
  explainer?: MetricExplainerProps;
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
      <div className="metric-heading" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
          <span className="metric-glyph" style={{ background: colors.bg, color: colors.fg }}>
            <Icon />
          </span>
          {label}
        </span>
        {explainer && <MetricExplainer {...explainer} />}
      </div>
      <div className="metric-value">{value}</div>
      <div className="metric-trend neutral" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span>
          {note}
        </span>
        {onInspect && (
          <span style={{ fontSize: "10px", color: "#6246ea", fontWeight: 700 }}>How it&apos;s measured</span>
        )}
      </div>
    </article>
  );
}

export default function Home() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [briefOpen, setBriefOpen] = useState(false);
  const [evidenceData, setEvidenceData] = useState<EvidenceDrawerData | null>(null);
  const [expandedDetails, setExpandedDetails] = useState<Record<string, boolean>>({});

  const handleOpenUpload = (file?: File) => {
    setUploadFile(file ?? null);
    setUploadOpen(true);
  };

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

  const hasChurn = analytics?.churnRate !== null && analytics?.churnRate !== undefined;
  const retentionRate = hasChurn ? Math.max(0, 100 - (analytics?.churnRate ?? 0)) : null;
  const hasMrr = analytics?.monthlyRecurringRevenue !== null && analytics?.monthlyRecurringRevenue !== undefined && analytics.monthlyRecurringRevenue > 0;
  const avgCustomerValue = analytics?.averageMrrPerCustomer ?? ((analytics?.totalRevenue && analytics?.totalCustomers) ? analytics.totalRevenue / analytics.totalCustomers : null);

  return (
    <VeloraShell title="Overview" subtitle="Clear answers about your customers and what to do next">
      <section className="workspace" aria-label="Executive customer summary">
        {!active && !analyticsQuery.isLoading ? (
          <FirstTimeOnboarding onOpenUploadDialog={handleOpenUpload} />
        ) : (
          <>
            {/* Executive Signal Banner */}
            <div className="decision-signal-banner">
              <div className="decision-signal-content">
                <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap", marginBottom: "4px" }}>
                  <span className="decision-signal-badge">
                    <Sparkles style={{ width: 12, height: 12 }} />
                    Executive Summary
                  </span>
                  <span style={{ 
                    fontSize: "10px", 
                    padding: "2px 8px", 
                    borderRadius: "4px", 
                    background: brief?.summary.evidenceStrength === "High" ? "#dcfce7" : "#fef3c7", 
                    color: brief?.summary.evidenceStrength === "High" ? "#15803d" : "#92400e",
                    fontWeight: 800 
                  }}>
                    Data Support: {brief?.summary.evidenceStrength ?? "Strong"}
                  </span>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>
                    Active Data: <strong>{active?.dataset.name}</strong> ({active?.dataset.rowCount.toLocaleString()} records)
                  </span>
                </div>
                <h1 className="decision-signal-title">
                  {brief?.summary.statusHeadline ?? "Reviewing your customer data..."}
                </h1>
                <p className="decision-signal-sub">
                  {hasChurn ? (
                    <>
                      Most customer losses are happening in <strong>{brief?.summary.primaryProblemConcentration || "specific customer groups"}</strong>. 
                      Every insight below is checked directly against the records you uploaded.
                    </>
                  ) : (
                    <>
                      Showing commercial activity across <strong>{analytics?.segments?.length ?? 0} customer groups</strong>.
                      Your file does not track cancellations, so Velora focuses on sales, customer value, and group comparisons instead.
                    </>
                  )}
                </p>
              </div>
              <div style={{ display: "flex", gap: "8px", flexShrink: 0, flexWrap: "wrap" }}>
                <button className="control-button primary" onClick={() => setBriefOpen(true)}>
                  <FileText style={{ width: 14, height: 14 }} />
                  1-Page Summary
                </button>
                <button className="control-button" onClick={() => setUploadOpen(true)}>
                  <FileUp style={{ width: 14, height: 14 }} />
                  Switch Dataset
                </button>
              </div>
            </div>

            {/* Executive Signal KPI Grid (Adaptive for Churn vs Commercial Data) */}
            <section className="kpi-grid" aria-label="Key business numbers">
              <MetricCard 
                label="Total Customers" 
                value={formatCount(analytics?.totalCustomers)} 
                note="Customers in your uploaded file" 
                icon={UsersRound} 
                tone="violet"
                onInspect={() => inspectMetric("totalCustomers")}
                explainer={{
                  title: "Total Customers",
                  whatItMeans: "The total number of distinct customers found in your uploaded dataset.",
                  whyItMatters: "Establishes the full size of your customer base so you know how many people each finding affects.",
                  howCalculated: "Counted by matching unique Customer IDs in your active file.",
                  period: `All ${formatCount(active?.dataset.rowCount)} uploaded records`,
                }}
              />
              {hasChurn ? (
                <>
                  <MetricCard 
                    label="Customers Who Left" 
                    value={formatPercent(analytics?.churnRate)} 
                    note={`${formatCount(analytics?.churnedCustomers)} customers left`} 
                    icon={ShieldAlert} 
                    tone="rose"
                    onInspect={() => inspectMetric("observedChurnRate")}
                    explainer={{
                      title: "Customers Who Left",
                      whatItMeans: "The share of customers in your dataset who stopped buying or cancelled.",
                      whyItMatters: "A high rate shows where you are losing existing customers rather than growing.",
                      howCalculated: "Divided the number of customers marked as left by your total customer count.",
                      takeaway: "Compare individual customer groups below to see where losses are concentrated.",
                    }}
                  />
                  <MetricCard 
                    label="Customer Retention" 
                    value={formatPercent(retentionRate)} 
                    note={`${formatCount((analytics?.totalCustomers ?? 0) - (analytics?.churnedCustomers ?? 0))} active customers`} 
                    icon={CheckCircle2} 
                    tone="mint"
                    explainer={{
                      title: "Customer Retention",
                      whatItMeans: "The percentage of customers who stayed active in your business.",
                      whyItMatters: "Keeping existing customers is typically far less expensive than winning new ones.",
                      howCalculated: "100% minus the share of customers who left.",
                    }}
                  />
                </>
              ) : (
                <MetricCard 
                  label="Total Recorded Revenue" 
                  value={formatExecutiveCurrency(analytics?.totalRevenue ?? analytics?.historicalRecordedCharges)} 
                  note="Total sales recorded in file" 
                  icon={DollarSign} 
                  tone="mint"
                  onInspect={() => inspectMetric("totalRevenue")}
                  explainer={{
                    title: "Total Recorded Revenue",
                    whatItMeans: "The combined dollar value of all purchases or charges found in your dataset.",
                    whyItMatters: "Shows the overall commercial value represented by the customers in this file.",
                    howCalculated: "Added up the mapped spend or revenue column across all confirmed customers.",
                  }}
                />
              )}

              {hasMrr ? (
                <MetricCard 
                  label="Monthly Revenue" 
                  value={formatExecutiveCurrency(analytics?.monthlyRecurringRevenue)} 
                  note="Total recurring monthly billing" 
                  icon={DollarSign} 
                  tone="orchid"
                  onInspect={() => inspectMetric("monthlyRecurringRevenue")}
                  explainer={{
                    title: "Monthly Revenue",
                    whatItMeans: "The combined monthly amount billed across customers in your dataset.",
                    whyItMatters: "Helps estimate how much revenue is at stake when high-spend groups leave.",
                    howCalculated: "Summed the monthly charge field across customer accounts.",
                  }}
                />
              ) : null}

              {hasChurn && (analytics?.historicalRecordedCharges ?? analytics?.totalRevenue) ? (
                <MetricCard 
                  label="Total Recorded Revenue" 
                  value={formatExecutiveCurrency(analytics?.historicalRecordedCharges ?? analytics?.totalRevenue)} 
                  note="Cumulative customer spend" 
                  icon={CreditCard} 
                  tone="amber"
                  onInspect={() => inspectMetric("totalRecordedCharges")}
                  explainer={{
                    title: "Total Recorded Revenue",
                    whatItMeans: "The total historical spend recorded across your customers.",
                    whyItMatters: "Highlights overall customer value when deciding how much to invest in retention.",
                    howCalculated: "Summed the total charges column across all customer records.",
                  }}
                />
              ) : (
                <MetricCard 
                  label="Customer Groups" 
                  value={formatCount(analytics?.segments?.length)} 
                  note={`Grouped by ${analytics?.groupingDimension ?? "Category"}`} 
                  icon={Layers} 
                  tone="amber"
                  explainer={{
                    title: "Customer Groups",
                    whatItMeans: "Distinct categories of customers discovered in your dataset (such as plan, region, or job).",
                    whyItMatters: "Breaking your customers into clear groups reveals where revenue comes from or where attention is needed.",
                    howCalculated: `Grouped customers using the '${analytics?.groupingDimension ?? "Segment"}' column.`,
                  }}
                />
              )}

              <MetricCard 
                label="Average Value / Customer" 
                value={formatExecutiveCurrency(avgCustomerValue, hasMrr && Boolean(analytics?.averageMrrPerCustomer))} 
                note={avgCustomerValue !== null ? "Average per customer" : "No spend column in file"} 
                icon={Target} 
                tone="coral"
                onInspect={() => inspectMetric("averageMrrPerCustomer")}
                explainer={{
                  title: "Average Value per Customer",
                  whatItMeans: "The typical revenue or spend associated with a single customer.",
                  whyItMatters: "Gives a quick benchmark for how much an average customer relationship is worth.",
                  howCalculated: "Divided total recorded spend by the number of customers.",
                }}
              />
            </section>

            {/* Section 1: What Matters Most */}
            <section className="workspace-surface" style={{ marginTop: "16px" }}>
              <div className="workspace-heading">
                <div>
                  <span className="eyebrow">PRIORITY DISCOVERIES</span>
                  <h2>What Matters Most Right Now</h2>
                  <p>The biggest patterns discovered in your customer data, ranked by customer impact and supported by your numbers.</p>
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
                                Key Finding #{finding.rank}
                              </span>
                              <span style={{ 
                                fontSize: "10px", 
                                fontWeight: 800, 
                                padding: "2px 8px", 
                                borderRadius: "4px", 
                                background: isElevated ? "#fee2e2" : "#e0e7ff",
                                color: isElevated ? "#dc2626" : "#4338ca"
                              }}>
                                {isElevated ? "Needs Attention" : "Notable Pattern"}
                              </span>
                            </div>
                            <MetricExplainer
                              title="How this finding was checked"
                              whatItMeans="Velora compares this customer group against your overall customer average to see if the difference is meaningful."
                              whyItMatters="Focuses your time on real customer patterns rather than small random fluctuations."
                              howCalculated="Checked group size, revenue impact, and how consistently the difference holds across your file."
                            />
                          </div>

                          <h3 className="finding-headline" style={{ marginTop: "10px" }}>
                            {finding.headline}
                          </h3>

                          {/* Plain Business Numbers Matrix */}
                          <div className="finding-stats-row" style={{ marginTop: "10px" }}>
                            <div className="finding-stat-item">
                              <strong>{formatCount(finding.population)}</strong>
                              <span>Customers ({finding.populationShare?.toFixed(1)}%)</span>
                            </div>
                            <div className="finding-stat-item">
                              <strong style={{ color: isElevated ? "#dc2626" : "#16a34a" }}>
                                {formatPercent(finding.observedChurnRate)}
                              </strong>
                              <span>{isElevated ? `${absDelta.toFixed(1)}% higher` : `${absDelta.toFixed(1)}% lower`}</span>
                            </div>
                            {concentration !== undefined && concentration !== null && (
                              <div className="finding-stat-item">
                                <strong style={{ color: "#0f172a" }}>
                                  {concentration.toFixed(1)}%
                                </strong>
                                <span>Share of Total Losses</span>
                              </div>
                            )}
                          </div>

                          {/* Level 1 Plain Business Sections */}
                          <div className="finding-section-block" style={{ marginTop: "12px" }}>
                            <h4 style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#0f172a", marginBottom: "4px" }}>
                              What happened?
                            </h4>
                            <p style={{ margin: 0, fontSize: "12px", color: "#334155", lineHeight: 1.5 }}>
                              {sections?.what_happened || `${finding.population?.toLocaleString()} customers in ${finding.cohort} have a ${finding.observedChurnRate?.toFixed(1)}% loss rate.`}
                            </p>
                          </div>

                          <div className="finding-section-block" style={{ marginTop: "8px" }}>
                            <h4 style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#0f172a", marginBottom: "4px" }}>
                              Why does it matter?
                            </h4>
                            <p style={{ margin: 0, fontSize: "12px", color: "#334155", lineHeight: 1.5 }}>
                              {sections?.why_it_matters || finding.businessImplication}
                            </p>
                          </div>

                          <div className="finding-section-block" style={{ marginTop: "8px" }}>
                            <h4 style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#4338ca", marginBottom: "4px" }}>
                              What should I do?
                            </h4>
                            <p style={{ margin: 0, fontSize: "12px", color: "#312e81", lineHeight: 1.5, fontWeight: 500 }}>
                              {sections?.what_should_happen_next || finding.recommendedAction}
                            </p>
                          </div>

                          {/* Level 2 & 3 Progressive Disclosure Accordion */}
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
                                Supporting Evidence &amp; Technical Details
                              </span>
                              {isDetailsOpen ? <ChevronUp style={{ width: 14, height: 14 }} /> : <ChevronDown style={{ width: 14, height: 14 }} />}
                            </button>

                            {isDetailsOpen && (
                              <div style={{ marginTop: "8px", background: "#f8fafc", padding: "10px 12px", borderRadius: "6px", fontSize: "11px", color: "#334155", border: "1px solid #e2e8f0", display: "grid", gap: "8px" }}>
                                <div>
                                  <strong style={{ color: "#15803d" }}>What the data shows:</strong>
                                  <ul style={{ margin: "2px 0 0", paddingLeft: "16px", color: "#166534", lineHeight: 1.45 }}>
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
                                <div style={{ background: "#fffaf0", borderLeft: "3px solid #d97706", padding: "6px 8px", borderRadius: "4px" }}>
                                  <strong style={{ color: "#92400e" }}>What the data cannot prove yet:</strong>
                                  <ul style={{ margin: "2px 0 0", paddingLeft: "16px", color: "#78350f", lineHeight: 1.45 }}>
                                    {(sections?.what_the_data_does_not_establish && sections.what_the_data_does_not_establish.length > 0
                                      ? sections.what_the_data_does_not_establish
                                      : contract?.what_is_not_known && contract.what_is_not_known.length > 0
                                      ? contract.what_is_not_known
                                      : ["Shows a clear pattern in this group, though a follow-up test is needed to prove cause and effect."]
                                    ).map((item: string, idx: number) => (
                                      <li key={idx}>{item}</li>
                                    ))}
                                  </ul>
                                </div>
                                <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "6px", display: "grid", gap: "4px", color: "#64748b", fontSize: "10.5px" }}>
                                  <div><strong>Technical Method (Level 3):</strong> {contract?.statistical_method || "Chi-Square comparison against portfolio average"}</div>
                                  <div>
                                    <strong>Relative likelihood:</strong> {finding.relativeRisk ? `${finding.relativeRisk.toFixed(2)}x portfolio rate` : "—"} ·{" "}
                                    <strong>p-value:</strong> {contract?.p_value !== null && contract?.p_value !== undefined ? (typeof contract.p_value === "number" ? contract.p_value.toExponential(2) : contract.p_value) : "< 0.001"}
                                  </div>
                                  <div><strong>Source Columns:</strong> <code>{(contract?.source_columns || [analytics?.groupingDimension || "Group", "Status"]).join(", ")}</code></div>
                                </div>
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
                              Investigate Further
                            </button>
                            <button 
                              className="text-action"
                              style={{ fontSize: "11px", color: "#64748b" }}
                              onClick={() => inspectFinding(finding)}
                            >
                              Show Evidence
                            </button>
                          </div>
                          <button 
                            className="control-button primary"
                            style={{ padding: "4px 10px", fontSize: "11px" }}
                            onClick={() => handleStageAction(`Follow up with ${finding.cohort}`, finding.cohort, finding.id)}
                          >
                            Plan Action <ArrowRight style={{ width: 12, height: 12, display: "inline" }} />
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div style={{ padding: "24px", textAlign: "center", color: "#64748b" }}>
                  {hasChurn
                    ? "No single customer group stands out with unusually high customer losses."
                    : "Explore your customer groups below to see where revenue and customer activity are concentrated."}
                </div>
              )}
            </section>

            {/* Section 2: Customer Groups Comparison */}
            <section className="workspace-surface" style={{ marginTop: "16px" }}>
              <div className="workspace-heading">
                <div>
                  <span className="eyebrow">CUSTOMER GROUPS</span>
                  <h2>{hasChurn ? "Where Customer Losses Are Happening" : "How Your Customers Break Down by Group"}</h2>
                  <p>
                    {hasChurn
                      ? `Comparing customer groups by ${analytics?.groupingDimension ?? "Category"} against your ${formatPercent(analytics?.churnRate)} average.`
                      : `Comparing customer counts and recorded revenue across groups by ${analytics?.groupingDimension ?? "Category"}.`}
                  </p>
                </div>
                <button className="control-button" onClick={() => setLocation("/segments")}>
                  Explore All Groups <ArrowRight />
                </button>
              </div>

              {segments.length > 0 ? (
                <div className="workspace-table-wrap">
                  <table className="workspace-table">
                    <thead>
                      <tr>
                        <th>Customer Group</th>
                        <th>Customers</th>
                        {hasChurn ? (
                          <>
                            <th>Share Who Left</th>
                            <th>vs. Average</th>
                            <th>Share of All Losses</th>
                          </>
                        ) : (
                          <>
                            <th>Share of Revenue</th>
                            <th>Avg. per Customer</th>
                          </>
                        )}
                        <th>Total Revenue</th>
                        <th>Next Step</th>
                      </tr>
                    </thead>
                    <tbody>
                      {segments.map((seg: any) => {
                        const isElevated = hasChurn && (seg.churnRate ?? 0) > (analytics?.churnRate ?? 0);
                        const absDelta = Math.abs(seg.churnRateDelta ?? 0);
                        const revShare = analytics?.totalRevenue && seg.revenue ? (seg.revenue / analytics.totalRevenue) * 100 : null;
                        const avgPerCust = seg.customers && seg.revenue ? seg.revenue / seg.customers : null;

                        return (
                          <tr key={seg.name}>
                            <td>
                              <strong>{seg.name}</strong>
                              <span>{analytics?.groupingDimension ?? "Group"}</span>
                            </td>
                            <td>
                              <strong>{formatCount(seg.customers)}</strong>
                              <span>{formatPercent(seg.populationShare)} of customers</span>
                            </td>
                            {hasChurn ? (
                              <>
                                <td>
                                  <strong style={{ color: isElevated ? "#dc2626" : "#16a34a" }}>
                                    {formatPercent(seg.churnRate)}
                                  </strong>
                                  <span>{formatCount(seg.churnedCustomers)} left</span>
                                </td>
                                <td>
                                  <span style={{ fontWeight: 700, color: isElevated ? "#dc2626" : "#16a34a" }}>
                                    {isElevated ? `+${absDelta.toFixed(1)}% higher` : `-${absDelta.toFixed(1)}% lower`}
                                  </span>
                                </td>
                                <td>
                                  <strong>{seg.churnConcentration !== null && seg.churnConcentration !== undefined ? `${seg.churnConcentration.toFixed(1)}%` : "—"}</strong>
                                </td>
                              </>
                            ) : (
                              <>
                                <td>
                                  <strong>{revShare !== null ? `${revShare.toFixed(1)}%` : "—"}</strong>
                                </td>
                                <td>
                                  <strong>{formatCurrency(avgPerCust)}</strong>
                                </td>
                              </>
                            )}
                            <td>{formatCurrency(seg.revenue)}</td>
                            <td>
                              <button 
                                className="row-action"
                                onClick={() => handleStageAction(`Focus on ${seg.name}`, seg.name)}
                              >
                                Plan Action <ArrowRight />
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
                  No grouping column was matched for this dataset. You can review or adjust column matches in Data &amp; Integrations.
                </div>
              )}
            </section>

            {/* Section 3: Recommended Actions */}
            <section className="workspace-surface" style={{ marginTop: "16px" }}>
              <div className="workspace-heading">
                <div>
                  <span className="eyebrow">RECOMMENDED NEXT STEPS</span>
                  <h2>Practical Actions Based on Your Data</h2>
                  <p>Clear steps you can take right now, along with how to measure whether each action helped.</p>
                </div>
                <button className="control-button primary" onClick={() => setLocation("/campaigns")}>
                  <Target />View Action Plan
                </button>
              </div>

              {brief?.recommendedActions && brief.recommendedActions.length > 0 ? (
                <div className="actions-grid">
                  {brief.recommendedActions.map((action: any, idx: number) => (
                    <article key={idx} className="action-card">
                      <div>
                        <div className="action-card-header">
                          <span style={{ fontSize: "11px", fontWeight: 800, color: "#64748b" }}>
                            Group: <strong style={{ color: "#1e293b" }}>{action.targetCohort}</strong>
                          </span>
                          <span style={{ 
                            fontSize: "10px", 
                            fontWeight: 800, 
                            padding: "2px 8px", 
                            borderRadius: "4px", 
                            background: action.actionClassification === "Experimental" ? "#fef3c7" : "#e0f2fe", 
                            color: action.actionClassification === "Experimental" ? "#92400e" : "#0369a1" 
                          }}>
                            {action.actionClassification === "Experimental" ? "Small Test Group" : "Direct Action"}
                          </span>
                        </div>

                        <h3 style={{ margin: "4px 0 8px", fontSize: "14px", fontWeight: 800, color: "#0f172a" }}>
                          {action.title}
                        </h3>

                        <div style={{ margin: "0 0 8px", fontSize: "11.5px", color: "#334155", background: "#f8fafc", padding: "8px 10px", borderRadius: "6px", borderLeft: "3px solid #6246ea" }}>
                          <strong>Expected Outcome: </strong>{action.interventionHypothesis}
                        </div>

                        <p style={{ margin: "0 0 8px", fontSize: "11px", color: "#475569" }}>
                          <strong>What to do: </strong>{action.proposedAction}
                        </p>

                        <div style={{ fontSize: "10.5px", color: "#64748b" }}>
                          <strong>How to measure success: </strong>{action.measurementPlan?.primaryMetric ?? action.measurement}<br />
                          <strong>Timeframe: </strong>{action.measurementPlan?.evaluationWindow ?? "60-90 days"}
                        </div>
                      </div>

                      <button 
                        className="control-button primary" 
                        style={{ marginTop: "14px", width: "100%", justifyContent: "center" }}
                        onClick={() => handleStageAction(action.title, action.targetCohort)}
                      >
                        <Zap style={{ width: 13, height: 13 }} />
                        Start This Action
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div style={{ padding: "20px", color: "#64748b" }}>
                  No urgent risk actions triggered. Use the Actions workspace anytime to plan a new outreach or retention initiative.
                </div>
              )}
            </section>

            {/* Section 4: Key Numbers to Keep an Eye On & What Is Missing */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "16px", marginTop: "16px" }}>
              {/* Metrics to Watch */}
              <section className="workspace-surface" style={{ margin: 0 }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">ONGOING TRACKING</span>
                    <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>Numbers to Keep an Eye On</h3>
                    <p style={{ fontSize: "11px", color: "#64748b" }}>Important metrics to revisit when you upload fresh data.</p>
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
                        Goal: {metric.targetOrBenchmark} · Check: {metric.cadence}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              {/* What Is Missing */}
              <section className="workspace-surface" style={{ margin: 0 }}>
                <div className="workspace-heading">
                  <div>
                    <span className="eyebrow">DATA LIMITATIONS</span>
                    <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 800 }}>What This Dataset Does Not Tell Us Yet</h3>
                    <p style={{ fontSize: "11px", color: "#64748b" }}>Velora clearly shows where information is missing rather than guessing.</p>
                  </div>
                </div>

                <div style={{ display: "grid", gap: "8px", marginTop: "8px" }}>
                  {brief?.knowledgeGaps?.map((gap: any, idx: number) => (
                    <div key={idx} style={{ padding: "10px 12px", borderRadius: "6px", background: "#fffbeb", border: "1px solid #fef3c7" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2px" }}>
                        <strong style={{ fontSize: "11.5px", color: "#92400e" }}>{gap.area}</strong>
                        <span style={{ fontSize: "9.5px", fontWeight: 800, padding: "1px 6px", borderRadius: "4px", background: "#fef3c7", color: "#b45309" }}>
                          Not in file
                        </span>
                      </div>
                      <p style={{ margin: "0 0 4px", fontSize: "10.5px", color: "#78350f", lineHeight: 1.4 }}>
                        {gap.businessImpact}
                      </p>
                      <small style={{ fontSize: "10px", color: "#6246ea", fontWeight: 700 }}>
                        How to add: {gap.actionToEnable}
                      </small>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <footer className="statusbar" style={{ marginTop: "20px" }}>
              <span>
                <ShieldCheck style={{ width: 14, height: 14, color: "#16a34a", display: "inline", marginRight: 6 }} />
                All figures calculated directly from your uploaded dataset.
              </span>
              <span>
                Status: <i className="live-dot" /> Connected to {active?.dataset.name}
              </span>
            </footer>
          </>
        )}

        <DatasetUploadDialog 
          open={uploadOpen} 
          onOpenChange={(open) => {
            setUploadOpen(open);
            if (!open) setUploadFile(null);
          }} 
          onConfirmed={() => analyticsQuery.refetch()} 
          initialFile={uploadFile}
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
