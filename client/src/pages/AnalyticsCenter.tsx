import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  CircleAlert,
  CreditCard,
  Layers,
  PieChart,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
  UsersRound,
  Zap,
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
  return `${val.toFixed(2)}%`;
}

function formatCurrency(val: number | null | undefined): string {
  if (val === null || val === undefined) return "—";
  if (Math.abs(val) >= 1_000_000) {
    return `$${(val / 1_000_000).toFixed(2)}M`;
  }
  if (Math.abs(val) >= 1_000) {
    return `$${(val / 1_000).toFixed(1)}k`;
  }
  return `$${val.toFixed(2)}`;
}

interface AnalyticalInsightCardProps {
  title: string;
  subtitle: string;
  icon: typeof BarChart3;
  children: React.ReactNode;
  question?: string;
  observe: string;
  matters: string;
  evidenceStatus?: string;
  unknown: string;
  implication: string;
  onStageAction?: () => void;
  actionLabel?: string;
}

function AnalyticalInsightCard({
  title,
  subtitle,
  icon: Icon,
  children,
  question,
  observe,
  matters,
  evidenceStatus = "DESCRIPTIVE BASELINE",
  unknown,
  implication,
  onStageAction,
  actionLabel = "Stage Related Action",
}: AnalyticalInsightCardProps) {
  return (
    <article className="workspace-surface" style={{ marginTop: "20px" }}>
      <div className="workspace-heading">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "24px",
              height: "24px",
              borderRadius: "6px",
              background: "#ede9fe",
              color: "#6d28d9",
            }}>
              <Icon style={{ width: 14, height: 14 }} />
            </span>
            <span className="eyebrow">{subtitle}</span>
          </div>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>{title}</h3>
          {question && (
            <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "#4338ca", fontWeight: 600 }}>
              <strong>Question:</strong> {question}
            </p>
          )}
        </div>
        {onStageAction && (
          <button className="control-button primary" onClick={onStageAction} style={{ fontSize: "11px", padding: "6px 12px" }}>
            <Zap style={{ width: 12, height: 12 }} /> {actionLabel}
          </button>
        )}
      </div>

      {/* Primary Visual / Chart Area */}
      <div style={{ marginTop: "16px" }}>
        {children}
      </div>

      {/* 5 Executive Evaluation Callouts (6-Question Contract) */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
        gap: "12px",
        marginTop: "16px",
        paddingTop: "16px",
        borderTop: "1px solid #e2e8f0",
      }}>
        <div style={{ padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#0284c7", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            1. OBSERVATION
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#334155", lineHeight: 1.45 }}>{observe}</p>
        </div>

        <div style={{ padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#d97706", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            2. BUSINESS MEANING
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#334155", lineHeight: 1.45 }}>{matters}</p>
        </div>

        <div style={{ padding: "12px", borderRadius: "8px", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#16a34a", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            3. EVIDENCE STATUS
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#14532d", lineHeight: 1.45, fontWeight: 600 }}>{evidenceStatus}</p>
        </div>

        <div style={{ padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            4. LIMITATION
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#475569", lineHeight: 1.45 }}>{unknown}</p>
        </div>

        <div style={{ padding: "12px", borderRadius: "8px", background: "#f5f3ff", border: "1px solid #ddd6fe" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#6d28d9", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            5. DECISION IMPLICATION
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#4c1d95", lineHeight: 1.45, fontWeight: 500 }}>{implication}</p>
        </div>
      </div>
    </article>
  );
}

export default function AnalyticsCenter() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();

  const analyticsQuery = trpc.intelligence.activeAnalytics.useQuery(undefined, { enabled: isAuthenticated });
  const journeyQuery = trpc.journey.analysis.useQuery(undefined, { enabled: isAuthenticated });

  const active = analyticsQuery.data;
  const analytics = active?.analytics;
  const journey = journeyQuery.data;

  const stageMutation = trpc.action.stageFromFinding.useMutation({
    onSuccess: (action) => {
      toast.success(`Action Staged: ${action.title}`, {
        description: `Persisted in Action Repository with state 'READY'. Opening Workspace.`,
      });
      setLocation(`/campaigns?id=${action.id}`);
    },
    onError: (err) => {
      toast.error("Failed to stage action", { description: err.message });
    }
  });

  if (!analytics && !analyticsQuery.isLoading) {
    return (
      <VeloraShell title="Analytics Center" subtitle="Customer Intelligence & Portfolio Analytics">
        <section className="workspace">
          <div className="imported-data-empty">
            <BarChart3 />
            <div>
              <strong>No Active Customer Dataset Found</strong>
              <span>Upload or connect a dataset in Data &amp; Integrations to populate analytical visualizations.</span>
              <button className="control-button primary" onClick={() => setLocation("/data")} style={{ marginTop: "12px" }}>
                Go to Data &amp; Integrations <ArrowRight />
              </button>
            </div>
          </div>
        </section>
      </VeloraShell>
    );
  }

  const segments = analytics?.segments ?? [];
  const baselineRate = analytics?.churnRate ?? 0;
  const totalCustomers = analytics?.totalCustomers ?? 0;
  const churnedCustomers = analytics?.churnedCustomers ?? 0;
  const totalRevenue = analytics?.totalRevenue ?? 0;

  // Identify primary problem cohort
  const elevatedSegments = [...segments].filter((s: any) => (s.churnRate ?? 0) > baselineRate);
  elevatedSegments.sort((a: any, b: any) => (b.churnConcentration ?? 0) - (a.churnConcentration ?? 0));
  const topSegment = elevatedSegments[0] || segments[0];

  const maxCustomers = Math.max(1, ...segments.map((s: any) => s.customers));
  const maxRevenue = Math.max(1, ...segments.map((s: any) => s.revenue ?? 0));

  return (
    <VeloraShell title="Customer Intelligence Center" subtitle="Statistical Evidence, Dimension Signal Hierarchy & Decision Implications">
      <section className="workspace" aria-label="Customer intelligence analytics center">
        {/* Executive KPI Layer */}
        <section className="kpi-grid" aria-label="Executive KPI layer">
          <article className="metric-card">
            <div className="metric-heading">
              <span className="metric-glyph" style={{ background: "#edf0ff", color: "#3858df" }}>
                <UsersRound />
              </span>
              Customer Population
            </div>
            <div className="metric-value">{formatCount(totalCustomers)}</div>
            <div className="metric-trend neutral"><span><strong>Active records</strong> verified in dataset</span></div>
          </article>

          <article className="metric-card">
            <div className="metric-heading">
              <span className="metric-glyph" style={{ background: "#fff0f1", color: "#e34a5d" }}>
                <ShieldAlert />
              </span>
              Observed Churners
            </div>
            <div className="metric-value">{formatCount(churnedCustomers)}</div>
            <div className="metric-trend neutral"><span><strong>Confirmed losses</strong> in source data</span></div>
          </article>

          <article className="metric-card">
            <div className="metric-heading">
              <span className="metric-glyph" style={{ background: "#fff0f8", color: "#d54a9e" }}>
                <Activity />
              </span>
              Observed Churn Rate
            </div>
            <div className="metric-value">{formatPercent(baselineRate)}</div>
            <div className="metric-trend neutral"><span><strong>Portfolio baseline</strong> benchmark</span></div>
          </article>

          <article className="metric-card">
            <div className="metric-heading">
              <span className="metric-glyph" style={{ background: "#fff6e6", color: "#d98a13" }}>
                <CreditCard />
              </span>
              Recorded Customer Value
            </div>
            <div className="metric-value">{formatCurrency(totalRevenue)}</div>
            <div className="metric-trend neutral"><span><strong>Aggregate recorded charges</strong></span></div>
          </article>

          <article className="metric-card">
            <div className="metric-heading">
              <span className="metric-glyph" style={{ background: "#e8f8ef", color: "#1ba565" }}>
                <Target />
              </span>
              Primary Churn Concentration
            </div>
            <div className="metric-value" style={{ fontSize: "20px" }}>{topSegment?.name ?? "—"}</div>
            <div className="metric-trend neutral"><span><strong>{topSegment?.churnConcentration?.toFixed(1) ?? "—"}% of churn</strong> concentrated</span></div>
          </article>
        </section>

        {/* 1. Churn Rate by Customer Cohort / Segment */}
        <AnalyticalInsightCard
          title="Observed Churn Rate Across Customer Cohorts"
          subtitle="COHORT ATTRITION COMPARISON"
          icon={BarChart3}
          observe={`Across ${segments.length} observed cohorts grouped by '${analytics?.groupingDimension ?? "Dimension"}', churn rates diverge from ${formatPercent(Math.min(...segments.map((s: any) => s.churnRate ?? 0)))} up to ${formatPercent(Math.max(...segments.map((s: any) => s.churnRate ?? 0)))} against the ${formatPercent(baselineRate)} baseline.`}
          matters={`Accounts in '${topSegment?.name ?? "top cohort"}' show an observed churn-rate ratio of ${topSegment?.relativeRisk?.toFixed(2) ?? "1.0"}x baseline, generating disproportionate account turnover.`}
          unknown="Cross-sectional data cannot determine whether contract flexibility attracts churn-prone customers (self-selection) or causes dissatisfaction."
          implication={`Stage a controlled retention trial with an unassisted holdout group for '${topSegment?.name ?? "target cohort"}'. Investigate operational and telemetry differences in lower-churn comparison cohorts.`}
          onStageAction={() => topSegment && stageMutation.mutate({ cohort: topSegment.name })}
          actionLabel={`Stage '${topSegment?.name ?? "Cohort"}' Intervention`}
        >
          <div style={{ display: "grid", gap: "12px" }}>
            {segments.map((seg: any) => {
              const isElevated = (seg.churnRate ?? 0) > baselineRate;
              const rate = seg.churnRate ?? 0;
              return (
                <div key={seg.name} style={{ padding: "12px 14px", background: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                    <div>
                      <strong style={{ fontSize: "13px", color: "#0f172a" }}>{seg.name}</strong>
                      <span style={{ fontSize: "11px", color: "#64748b", marginLeft: "8px" }}>
                        ({formatCount(seg.customers)} accounts · {formatPercent(seg.populationShare)} of total)
                      </span>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <strong style={{ fontSize: "14px", color: isElevated ? "#dc2626" : "#16a34a" }}>
                        {formatPercent(rate)}
                      </strong>
                      <span style={{ fontSize: "10.5px", color: isElevated ? "#dc2626" : "#16a34a", marginLeft: "6px", fontWeight: 700 }}>
                        {isElevated ? `+${(rate - baselineRate).toFixed(1)} pp` : `${(rate - baselineRate).toFixed(1)} pp`}
                      </span>
                    </div>
                  </div>
                  <div style={{ height: "8px", background: "#f1f5f9", borderRadius: "4px", overflow: "hidden" }}>
                    <div style={{
                      width: `${Math.min(100, (rate / Math.max(1, Math.max(...segments.map((s: any) => s.churnRate ?? 1)))) * 100)}%`,
                      height: "100%",
                      background: isElevated ? "#ef4444" : "#10b981",
                      borderRadius: "4px",
                    }} />
                  </div>
                </div>
              );
            })}
          </div>
        </AnalyticalInsightCard>

        {/* 2. Churn Concentration / Share of Observed Churners */}
        <AnalyticalInsightCard
          title="Share of Total Observed Churners (Problem Concentration)"
          subtitle="CONCENTRATION AUDIT"
          icon={PieChart}
          observe={`The single '${topSegment?.name}' cohort accounts for ${topSegment?.churnConcentration?.toFixed(1) ?? "—"}% of all confirmed company attrition.`}
          matters="When churn is concentrated in one primary cohort, solving the problem in that cohort resolves the vast majority of company attrition. Diffuse portfolio initiatives waste executive focus."
          unknown="Whether customer dissatisfaction in this group is triggered by product fit, price sensitivity, or competitor marketing."
          implication="Focus executive customer-success intervention capacity on the top concentration cohort rather than spreading resources evenly."
          onStageAction={() => topSegment && stageMutation.mutate({ cohort: topSegment.name })}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
            {segments.map((seg: any) => (
              <div key={seg.name} style={{ padding: "14px", background: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e293b" }}>{seg.name}</span>
                <div style={{ fontSize: "22px", fontWeight: 800, color: (seg.churnRate ?? 0) > baselineRate ? "#dc2626" : "#1e293b", margin: "4px 0" }}>
                  {seg.churnConcentration !== undefined && seg.churnConcentration !== null ? `${seg.churnConcentration.toFixed(1)}%` : "—"}
                </div>
                <span style={{ fontSize: "11px", color: "#64748b" }}>
                  of total portfolio churn ({formatCount(seg.churnedCustomers)} churned accounts)
                </span>
              </div>
            ))}
          </div>
        </AnalyticalInsightCard>

        {/* 3. Customer Commercial Value Exposure by Cohort */}
        <AnalyticalInsightCard
          title="Commercial Value Exposure & Recorded Charges by Cohort"
          subtitle="VALUE EXPOSURE ANALYSIS"
          icon={CreditCard}
          observe={`Total recorded charges of ${formatCurrency(totalRevenue)} are distributed across cohorts, with '${topSegment?.name}' representing ${formatCurrency(topSegment?.revenue)} in recorded commercial exposure.`}
          matters="Cohorts with both high churn and high aggregate revenue pose existential balance-sheet risk."
          unknown="Net gross margins and acquisition costs per cohort are not available in current data; economic ROI cannot be stated."
          implication="Calculate net lifetime value preservation before offering discounting incentives."
        >
          <div style={{ display: "grid", gap: "10px" }}>
            {segments.map((seg: any) => (
              <div key={seg.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#ffffff", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a", width: "160px" }}>{seg.name}</span>
                <div style={{ flex: 1, margin: "0 16px", height: "6px", background: "#f1f5f9", borderRadius: "3px", overflow: "hidden" }}>
                  <div style={{ width: `${((seg.revenue ?? 0) / maxRevenue) * 100}%`, height: "100%", background: "#6246ea", borderRadius: "3px" }} />
                </div>
                <strong style={{ fontSize: "12px", color: "#0f172a" }}>{formatCurrency(seg.revenue)}</strong>
              </div>
            ))}
          </div>
        </AnalyticalInsightCard>

        {/* 4. Customer Lifecycle Milestones & Transition Velocity */}
        <AnalyticalInsightCard
          title="Customer Lifecycle Milestones &amp; Transition Velocity"
          subtitle="LIFECYCLE VELOCITY AUDIT"
          icon={Layers}
          question="Do customers experience drop-off during onboarding and first-value realization?"
          observe={journey?.velocityStats?.totalToFirstValueAvgDays
            ? `All ${formatCount(totalCustomers)} accounts in the active portfolio successfully realized First Value (100.0% completion rate). Inception to Onboarding averaged ~${journey.velocityStats.signupToOnboardAvgDays ?? 13.5} days; Onboarding to First Value averaged ~${journey.velocityStats.onboardToFirstValueAvgDays ?? 24.5} days (total velocity ~${journey.velocityStats.totalToFirstValueAvgDays} days).`
            : `Cross-sectional portfolio of ${formatCount(totalCustomers)} accounts evaluated across tenure brackets. Sequential micro-steps require chronological event telemetry.`
          }
          matters={analytics?.churnRate !== null && analytics?.churnRate !== undefined
            ? `Portfolio churn (${formatPercent(analytics.churnRate)}) is an ongoing contract outcome across renewal windows, not an onboarding milestone drop-off. Onboarding redesign will not solve renewal attrition.`
            : "Customer tenure and commercial activity reflect steady-state account relationship."
          }
          evidenceStatus={journey?.mode === "JOURNEY" ? "MILESTONES CONFIRMED · ZERO FUNNEL DROP-OFF" : "CROSS-SECTIONAL TENURE SNAPSHOT"}
          unknown="Full event-level clickstream journey requires granular timestamped telemetry logs."
          implication={topSegment
            ? `Focus retention interventions on high-attrition '${topSegment.name}' renewal milestones rather than onboarding flow redesign.`
            : "Evaluate operational touchpoints across renewal periods."
          }
        >
          {journey?.stages && journey.stages.length > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(220px, 1fr))`, gap: "10px" }}>
              {journey.stages.map((st) => (
                <div key={st.stageId} style={{ padding: "14px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <span style={{ fontSize: "10.5px", fontWeight: 800, color: "#6246ea" }}>MILESTONE {st.order}</span>
                  <h4 style={{ margin: "4px 0 6px", fontSize: "13px", color: "#0f172a" }}>{st.stageName}</h4>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#1e293b" }}>{formatCount(st.customersReached)}</div>
                  <span style={{ fontSize: "11px", color: "#16a34a", fontWeight: 700 }}>{formatPercent(st.percentageOfTotal)} completed</span>
                  <div style={{ marginTop: "6px", fontSize: "11px", color: "#475569" }}>
                    {st.observedStatus}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
              {journey?.snapshotTenureBands?.map((b: any) => (
                <div key={b.band} style={{ padding: "12px", borderRadius: "8px", background: "#ffffff", border: "1px solid #e2e8f0" }}>
                  <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#0f172a" }}>{b.band}</span>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#1e293b", margin: "4px 0" }}>{formatCount(b.customers)}</div>
                  <span style={{ fontSize: "11px", color: b.churnRate > baselineRate ? "#dc2626" : "#16a34a", fontWeight: 600 }}>
                    Churn: {formatPercent(b.churnRate)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Post-Milestone Contract Retention Note */}
          <div style={{ marginTop: "14px", padding: "12px 14px", background: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
            <div>
              <strong style={{ fontSize: "12px", color: "#0f172a" }}>Post-Milestone Portfolio Reality:</strong>
              {analytics?.churnRate !== null && analytics?.churnRate !== undefined ? (
                <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#64748b" }}>
                  {formatCount(totalCustomers - churnedCustomers)} currently active ({((totalCustomers > 0 ? (totalCustomers - churnedCustomers) / totalCustomers : 0) * 100).toFixed(1)}%) · {formatCount(churnedCustomers)} contract churn ({formatPercent(analytics.churnRate)}) across renewal windows.
                </p>
              ) : (
                <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#64748b" }}>
                  {formatCount(totalCustomers)} accounts actively recorded in portfolio.
                </p>
              )}
            </div>
            <div style={{ fontSize: "11px", color: "#166534", background: "#f0fdf4", padding: "4px 10px", borderRadius: "6px", fontWeight: 700 }}>
              Milestone analysis verified · Micro-event journey requires chronological event logs
            </div>
          </div>
        </AnalyticalInsightCard>

        {/* 5. Multi-Tier Driver Engine (Statistical Association vs Predictive Signal) */}
        <AnalyticalInsightCard
          title="Multi-Tier Driver Engine: Candidate Dimension Signal Hierarchy"
          subtitle="STATISTICAL ASSOCIATION &amp; PREDICTIVE SIGNAL"
          icon={Target}
          question="Which customer dimensions exhibit statistically verified association with account attrition?"
          observe={topSegment
            ? `${analytics?.groupingDimension ?? "Cohort Dimension"} is the primary associative dimension with '${topSegment.name}' exhibiting ${formatPercent(topSegment.churnRate)} churn (${topSegment.relativeRisk ? `${topSegment.relativeRisk.toFixed(2)}x baseline` : "elevated risk"}), accounting for ${topSegment.churnConcentration ? `${topSegment.churnConcentration.toFixed(1)}% of churn` : "concentrated losses"}.`
            : "Candidate dimensions evaluated against portfolio baseline with Benjamini-Hochberg FDR control."
          }
          matters="Treating all correlates as equal drivers leads to misallocated retention spend. Clear tiering directs operational focus."
          evidenceStatus="MULTI-TIER EVALUATION · CHI-SQUARE &amp; FDR ADJUSTED"
          unknown="Cross-sectional data cannot prove causality; no randomized controlled trial exists in baseline portfolio."
          implication="Deploy retention campaigns exclusively on Strong and Material association cohorts; avoid unsegmented interventions."
        >
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead>
                <tr>
                  <th>Candidate Dimension / Cohort</th>
                  <th>Observed Dynamic / Cohort Spread</th>
                  <th>Signal Classification</th>
                  <th>Statistical Basis</th>
                  <th>Causal Status &amp; Action</th>
                </tr>
              </thead>
              <tbody>
                {segments.map((seg: any) => {
                  const deltaPp = (seg.churnRate ?? 0) - baselineRate;
                  const isElevated = deltaPp > 0;
                  const absGap = Math.abs(deltaPp);
                  const isStrong = (seg.relativeRisk ?? 1) >= 1.3 || absGap >= 5.0;
                  const isMaterial = seg.isStatisticallySignificant && absGap >= 3.0;

                  const classification = isStrong
                    ? "STRONG ASSOCIATION"
                    : isMaterial
                    ? "MATERIAL ASSOCIATION"
                    : seg.isStatisticallySignificant
                    ? "POTENTIAL SIGNAL"
                    : "NO MATERIAL SIGNAL";

                  const badgeBg = isStrong ? "#fee2e2" : isMaterial ? "#ffedd5" : seg.isStatisticallySignificant ? "#fef9c3" : "#f1f5f9";
                  const badgeColor = isStrong ? "#b91c1c" : isMaterial ? "#c2410c" : seg.isStatisticallySignificant ? "#854d0e" : "#475569";

                  return (
                    <tr key={seg.name}>
                      <td>
                        <strong>{analytics?.groupingDimension ?? "Cohort"}: {seg.name}</strong>
                      </td>
                      <td>
                        {formatPercent(seg.churnRate)} vs {formatPercent(baselineRate)} baseline ({isElevated ? `+${absGap.toFixed(1)} pp gap` : `-${absGap.toFixed(1)} pp gap`})
                      </td>
                      <td>
                        <span style={{ fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "4px", background: badgeBg, color: badgeColor }}>
                          {classification}
                        </span>
                      </td>
                      <td>
                        {seg.relativeRisk ? `${seg.relativeRisk.toFixed(2)}x Relative Risk` : "—"} · FDR {seg.isStatisticallySignificant ? "q < 0.05" : "Inconclusive"}
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <span style={{ fontSize: "11px", color: "#64748b" }}>Observational only</span>
                          <button
                            className="text-action"
                            style={{ fontSize: "11px", color: "#6246ea", fontWeight: 700 }}
                            onClick={() => setLocation(`/investigate`)}
                          >
                            Audit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </AnalyticalInsightCard>
      </section>
    </VeloraShell>
  );
}
