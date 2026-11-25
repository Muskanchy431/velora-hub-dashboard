import { VeloraShell } from "@/components/VeloraShell";
import { MetricExplainer } from "@/components/MetricExplainer";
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
            What to notice
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#334155", lineHeight: 1.45 }}>{observe}</p>
        </div>

        <div style={{ padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#d97706", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            Why it matters
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#334155", lineHeight: 1.45 }}>{matters}</p>
        </div>

        <div style={{ padding: "12px", borderRadius: "8px", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#16a34a", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            How well supported
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#14532d", lineHeight: 1.45, fontWeight: 600 }}>{evidenceStatus}</p>
        </div>

        <div style={{ padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            What we don&apos;t know yet
          </span>
          <p style={{ margin: 0, fontSize: "11.5px", color: "#475569", lineHeight: 1.45 }}>{unknown}</p>
        </div>

        <div style={{ padding: "12px", borderRadius: "8px", background: "#f5f3ff", border: "1px solid #ddd6fe" }}>
          <span style={{ fontSize: "10px", fontWeight: 800, color: "#6d28d9", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "4px" }}>
            What to do next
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
  const hasChurn = analytics?.churnRate !== null && analytics?.churnRate !== undefined;
  const baselineRate = analytics?.churnRate ?? 0;
  const totalCustomers = analytics?.totalCustomers ?? 0;
  const churnedCustomers = analytics?.churnedCustomers ?? 0;
  const totalRevenue = analytics?.totalRevenue ?? 0;

  // Identify primary group (problem cohort if churn exists, highest revenue/population group otherwise)
  const elevatedSegments = hasChurn
    ? [...segments].filter((s: any) => (s.churnRate ?? 0) > baselineRate).sort((a: any, b: any) => (b.churnConcentration ?? 0) - (a.churnConcentration ?? 0))
    : [...segments].sort((a: any, b: any) => (b.revenue ?? b.customers) - (a.revenue ?? a.customers));
  const topSegment = elevatedSegments[0] || segments[0];

  const maxRevenue = Math.max(1, ...segments.map((s: any) => s.revenue ?? 0));
  const maxCustomers = Math.max(1, ...segments.map((s: any) => s.customers ?? 0));

  return (
    <VeloraShell title="Business Analytics" subtitle="Clear visual answers to your key customer, retention, and revenue questions">
      <section className="workspace" aria-label="Business analytics">
        {/* Executive KPI Layer */}
        <section className="kpi-grid" aria-label="Key business numbers">
          <article className="metric-card">
            <div className="metric-heading" style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <span className="metric-glyph" style={{ background: "#edf0ff", color: "#3858df" }}>
                  <UsersRound />
                </span>
                Total Customers
              </span>
              <MetricExplainer
                title="Total Customers"
                whatItMeans="Total unique customers found in your active dataset."
                whyItMatters="Sets the overall scale for every group comparison below."
                howCalculated="Counted unique Customer IDs in your uploaded file."
              />
            </div>
            <div className="metric-value">{formatCount(totalCustomers)}</div>
            <div className="metric-trend neutral"><span>Confirmed in uploaded file</span></div>
          </article>

          {hasChurn ? (
            <>
              <article className="metric-card">
                <div className="metric-heading">
                  <span className="metric-glyph" style={{ background: "#fff0f1", color: "#e34a5d" }}>
                    <ShieldAlert />
                  </span>
                  Customers Who Left
                </div>
                <div className="metric-value">{formatCount(churnedCustomers)}</div>
                <div className="metric-trend neutral"><span>Recorded cancellations in file</span></div>
              </article>

              <article className="metric-card">
                <div className="metric-heading">
                  <span className="metric-glyph" style={{ background: "#fff0f8", color: "#d54a9e" }}>
                    <Activity />
                  </span>
                  Loss Rate (Overall)
                </div>
                <div className="metric-value">{formatPercent(baselineRate)}</div>
                <div className="metric-trend neutral"><span>Company-wide average</span></div>
              </article>
            </>
          ) : (
            <article className="metric-card">
              <div className="metric-heading">
                <span className="metric-glyph" style={{ background: "#e8f8ef", color: "#1ba565" }}>
                  <Layers />
                </span>
                Customer Groups
              </div>
              <div className="metric-value">{formatCount(segments.length)}</div>
              <div className="metric-trend neutral"><span>Grouped by {analytics?.groupingDimension ?? "Category"}</span></div>
            </article>
          )}

          <article className="metric-card">
            <div className="metric-heading">
              <span className="metric-glyph" style={{ background: "#fff6e6", color: "#d98a13" }}>
                <CreditCard />
              </span>
              Total Recorded Revenue
            </div>
            <div className="metric-value">{formatCurrency(totalRevenue)}</div>
            <div className="metric-trend neutral"><span>Combined customer spend</span></div>
          </article>

          <article className="metric-card">
            <div className="metric-heading">
              <span className="metric-glyph" style={{ background: "#e8f8ef", color: "#1ba565" }}>
                <Target />
              </span>
              {hasChurn ? "Group Most Affected" : "Largest Customer Group"}
            </div>
            <div className="metric-value" style={{ fontSize: "20px" }}>{topSegment?.name ?? "—"}</div>
            <div className="metric-trend neutral">
              <span>
                {hasChurn
                  ? `${topSegment?.churnConcentration?.toFixed(1) ?? "—"}% of all losses`
                  : `${formatCount(topSegment?.customers)} customers`}
              </span>
            </div>
          </article>
        </section>

        {/* 1. Retention / Churn Rate Chart (only when dataset contains churn column) */}
        {hasChurn && segments.length > 0 && (
          <>
            <AnalyticalInsightCard
              title="Are we losing more customers in certain groups?"
              subtitle="CUSTOMER RETENTION BY GROUP"
              icon={BarChart3}
              observe={`Across ${segments.length} customer groups by '${analytics?.groupingDimension ?? "Group"}', loss rates range from ${formatPercent(Math.min(...segments.map((s: any) => s.churnRate ?? 0)))} up to ${formatPercent(Math.max(...segments.map((s: any) => s.churnRate ?? 0)))} (company average is ${formatPercent(baselineRate)}).`}
              matters={`Customers in '${topSegment?.name ?? "top group"}' leave noticeably more often than average, creating most of the preventable customer turnover.`}
              evidenceStatus="VERIFIED FROM YOUR DATA"
              unknown="Shows which groups are leaving, though follow-up checks or customer feedback are needed to confirm why."
              implication={`Test a targeted outreach or plan improvement with '${topSegment?.name ?? "this group"}' first.`}
              onStageAction={() => topSegment && stageMutation.mutate({ cohort: topSegment.name })}
              actionLabel={`Plan Action for '${topSegment?.name ?? "Group"}'`}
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
                            ({formatCount(seg.customers)} customers · {formatPercent(seg.populationShare)} of base)
                          </span>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <strong style={{ fontSize: "14px", color: isElevated ? "#dc2626" : "#16a34a" }}>
                            {formatPercent(rate)}
                          </strong>
                          <span style={{ fontSize: "10.5px", color: isElevated ? "#dc2626" : "#16a34a", marginLeft: "6px", fontWeight: 700 }}>
                            {isElevated ? `${(rate - baselineRate).toFixed(1)}% above avg` : `${Math.abs(rate - baselineRate).toFixed(1)}% below avg`}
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

            <AnalyticalInsightCard
              title="Where is the customer loss problem concentrated?"
              subtitle="SHARE OF ALL LOST CUSTOMERS"
              icon={PieChart}
              observe={`The '${topSegment?.name}' group alone accounts for ${topSegment?.churnConcentration?.toFixed(1) ?? "—"}% of all lost customers.`}
              matters="Solving retention in your largest loss group has far more impact than spreading effort evenly across every customer."
              evidenceStatus="VERIFIED FROM YOUR DATA"
              unknown="Does not yet show whether customers leave due to price, product issues, or competitor offers."
              implication="Focus your retention team on the top one or two groups with the largest share of losses."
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
                      of all losses ({formatCount(seg.churnedCustomers)} customers)
                    </span>
                  </div>
                ))}
              </div>
            </AnalyticalInsightCard>
          </>
        )}

        {/* Commercial Customer Distribution (Great for Retail II & Bank Marketing, as well as Telco) */}
        {!hasChurn && segments.length > 0 && (
          <AnalyticalInsightCard
            title="How are customers distributed across groups?"
            subtitle="CUSTOMER GROUP SIZE"
            icon={BarChart3}
            observe={`Across ${segments.length} customer groups (${analytics?.groupingDimension ?? "Category"}), '${topSegment?.name ?? "top group"}' is the largest with ${formatCount(topSegment?.customers)} customers (${formatPercent(topSegment?.populationShare)} of your base).`}
            matters="Understanding where most of your customers sit helps prioritize marketing and service resources."
            evidenceStatus="VERIFIED FROM YOUR DATA"
            unknown="Your uploaded file does not contain a cancellation column, so retention loss rates cannot be shown."
            implication={`Review '${topSegment?.name ?? "top group"}' customers to see what keeps them engaged and buying.`}
            onStageAction={() => topSegment && stageMutation.mutate({ cohort: topSegment.name })}
            actionLabel={`Plan Action for '${topSegment?.name ?? "Group"}'`}
          >
            <div style={{ display: "grid", gap: "10px" }}>
              {segments.slice(0, 10).map((seg: any) => (
                <div key={seg.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "#ffffff", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                  <span style={{ fontSize: "12px", fontWeight: 600, color: "#0f172a", width: "160px" }}>{seg.name}</span>
                  <div style={{ flex: 1, margin: "0 16px", height: "8px", background: "#f1f5f9", borderRadius: "4px", overflow: "hidden" }}>
                    <div style={{ width: `${((seg.customers ?? 0) / maxCustomers) * 100}%`, height: "100%", background: "#6246ea", borderRadius: "4px" }} />
                  </div>
                  <strong style={{ fontSize: "12px", color: "#0f172a" }}>{formatCount(seg.customers)} ({formatPercent(seg.populationShare)})</strong>
                </div>
              ))}
            </div>
          </AnalyticalInsightCard>
        )}

        {/* 3. Where revenue comes from (only if revenue is mapped) */}
        {totalRevenue > 0 && segments.length > 0 && (
          <AnalyticalInsightCard
            title="Which customer groups bring in the most revenue?"
            subtitle="REVENUE BY CUSTOMER GROUP"
            icon={CreditCard}
            observe={`Total recorded spend of ${formatCurrency(totalRevenue)} is spread across ${segments.length} groups, led by '${topSegment?.name}' (${formatCurrency(topSegment?.revenue)}).`}
            matters={hasChurn
              ? "Groups with both high spend and high customer loss represent the highest potential revenue at risk."
              : "Groups with higher total spend drive the largest share of your business revenue."}
            evidenceStatus="VERIFIED FROM YOUR DATA"
            unknown="Profit margins and customer acquisition costs are not in this file, so net profit cannot be calculated."
            implication={hasChurn
              ? "Prioritize high-revenue groups when planning retention incentives or VIP outreach."
              : "Focus VIP loyalty rewards and product attention on your top revenue-generating customer groups."}
          >
            <div style={{ display: "grid", gap: "10px" }}>
              {segments.slice(0, 10).map((seg: any) => (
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
        )}

        {/* 4. Customer Lifespan / Milestones */}
        <AnalyticalInsightCard
          title="How long do customers stay and engage?"
          subtitle="CUSTOMER LIFESPAN & STAGES"
          icon={Layers}
          question={hasChurn ? "When do customers become less active or leave?" : "How are customers distributed across activity levels?"}
          observe={journey?.velocityStats?.totalToFirstValueAvgDays
            ? `All ${formatCount(totalCustomers)} customers in the file reached activation in an average of ~${journey.velocityStats.totalToFirstValueAvgDays} days.`
            : `Showing customer distribution across ${formatCount(totalCustomers)} customers.`
          }
          matters={hasChurn
            ? `Understanding when customers leave helps you reach out right before the riskiest point in their relationship.`
            : "Highlights how your customers break down across different experience or activity levels."}
          evidenceStatus={journey?.mode === "JOURNEY" ? "DATED MILESTONES AVAILABLE" : "CUSTOMER SNAPSHOT"}
          unknown="Detailed step-by-step journeys require timestamped login or purchase event logs."
          implication={hasChurn
            ? "Check whether newer customers leave faster than long-term customers and focus onboarding support accordingly."
            : "Review whether newer or less active groups respond well to tailored onboarding or follow-up."}
        >
          {journey?.stages && journey.stages.length > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(220px, 1fr))`, gap: "10px" }}>
              {journey.stages.map((st) => (
                <div key={st.stageId} style={{ padding: "14px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <span style={{ fontSize: "10.5px", fontWeight: 800, color: "#6246ea" }}>STAGE {st.order}</span>
                  <h4 style={{ margin: "4px 0 6px", fontSize: "13px", color: "#0f172a" }}>{st.stageName}</h4>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#1e293b" }}>{formatCount(st.customersReached)}</div>
                  <span style={{ fontSize: "11px", color: "#16a34a", fontWeight: 700 }}>{formatPercent(st.percentageOfTotal)} reached</span>
                </div>
              ))}
            </div>
          ) : journey?.snapshotTenureBands && journey.snapshotTenureBands.length > 0 ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
              {journey.snapshotTenureBands.map((b: any) => (
                <div key={b.band} style={{ padding: "12px", borderRadius: "8px", background: "#ffffff", border: "1px solid #e2e8f0" }}>
                  <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#0f172a" }}>{b.band}</span>
                  <div style={{ fontSize: "18px", fontWeight: 800, color: "#1e293b", margin: "4px 0" }}>{formatCount(b.customers)}</div>
                  {hasChurn && (
                    <span style={{ fontSize: "11px", color: b.churnRate > baselineRate ? "#dc2626" : "#16a34a", fontWeight: 600 }}>
                      Left: {formatPercent(b.churnRate)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: "16px", color: "#64748b", fontSize: "12px" }}>
              Tenure or milestone date columns were not found in this file.
            </div>
          )}
        </AnalyticalInsightCard>

        {/* 5. Which groups need attention most (Churn datasets only) */}
        {hasChurn && segments.length > 0 && (
          <AnalyticalInsightCard
            title="Which customer groups need attention most?"
            subtitle="PRIORITY COMPARISON"
            icon={Target}
            observe={topSegment
              ? `'${topSegment.name}' has a ${formatPercent(topSegment.churnRate)} loss rate and accounts for ${topSegment.churnConcentration ? `${topSegment.churnConcentration.toFixed(1)}% of all losses` : "a significant share of losses"}.`
              : "Compared all customer groups against your company average."
            }
            matters="Separates large, well-supported differences from small fluctuations so your team works on what moves the needle."
            evidenceStatus="CHECKED AGAINST PORTFOLIO AVERAGE"
            unknown="Patterns show which groups lose customers most often; a follow-up test is needed to prove why."
            implication="Focus outreach on groups labeled 'Strong Difference' rather than spreading budget across every group."
          >
            <div className="workspace-table-wrap">
              <table className="workspace-table">
                <thead>
                  <tr>
                    <th>Customer Group</th>
                    <th>Loss Rate vs. Average</th>
                    <th>Support Level</th>
                    <th>Action</th>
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
                      ? "Strong Difference"
                      : isMaterial
                      ? "Clear Difference"
                      : seg.isStatisticallySignificant
                      ? "Small Difference"
                      : "Similar to Average";

                    const badgeBg = isStrong ? "#fee2e2" : isMaterial ? "#ffedd5" : seg.isStatisticallySignificant ? "#fef9c3" : "#f1f5f9";
                    const badgeColor = isStrong ? "#b91c1c" : isMaterial ? "#c2410c" : seg.isStatisticallySignificant ? "#854d0e" : "#475569";

                    return (
                      <tr key={seg.name}>
                        <td>
                          <strong>{seg.name}</strong>
                        </td>
                        <td>
                          {formatPercent(seg.churnRate)} vs. {formatPercent(baselineRate)} avg ({isElevated ? `+${absGap.toFixed(1)}% higher` : `-${absGap.toFixed(1)}% lower`})
                        </td>
                        <td>
                          <span style={{ fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "4px", background: badgeBg, color: badgeColor }}>
                            {classification}
                          </span>
                        </td>
                        <td>
                          <button
                            className="text-action"
                            style={{ fontSize: "11px", color: "#6246ea", fontWeight: 700 }}
                            onClick={() => setLocation(`/investigate`)}
                          >
                            Investigate
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AnalyticalInsightCard>
        )}
      </section>
    </VeloraShell>
  );
}
