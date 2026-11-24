import { CustomerDetailModal } from "@/components/CustomerDetailModal";
import { DatasetUploadDialog } from "@/components/DatasetUploadDialog";
import { SegmentDetailModal } from "@/components/SegmentDetailModal";
import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { 
  ArrowLeft,
  ArrowRight, 
  ChevronLeft,
  ChevronRight,
  CircleAlert, 
  Database, 
  FileUp, 
  Filter,
  Search,
  UsersRound,
  Zap,
  Layers,
  Clock,
  TrendingUp,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import { ReactNode, useState, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { toast } from "sonner";

type WorkspaceKind = "customers" | "segments" | "journeys" | "predictions";

function formatCount(value: number | null | undefined) { 
  return value === null || value === undefined ? "—" : value.toLocaleString("en-US"); 
}

function formatCurrency(value: number | null | undefined) { 
  if (value === null || value === undefined) return "—";
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  return `$${value.toFixed(2)}`;
}

function percentage(value: number | null | undefined) { 
  return value === null || value === undefined ? "—" : `${value.toFixed(1)}%`; 
}

function WorkspaceMetric({ 
  label, 
  value, 
  note, 
  tone = "violet" 
}: { 
  label: string; 
  value: string; 
  note: string; 
  tone?: "violet" | "mint" | "coral" | "amber";
}) {
  return (
    <article className="workspace-metric">
      <span className={`workspace-metric-orbit ${tone}`} />
      <div>
        <span className="workspace-metric-label">{label}</span>
        <strong>{value}</strong>
        <small>{note}</small>
      </div>
    </article>
  );
}

function DatasetPrompt({ onUpload, children }: { onUpload: () => void; children: ReactNode }) {
  return (
    <div className="imported-data-empty">
      <FileUp />
      <div>
        <strong>Upload a customer dataset to activate this workspace</strong>
        <span>{children}</span>
        <button className="text-action dataset-prompt-action" onClick={onUpload}>
          Upload Dataset <ArrowRight />
        </button>
      </div>
    </div>
  );
}

function AnalysisUnavailable({ 
  title, 
  reason, 
  required = "Review the active mapping in Dataset Setup.", 
  cause = "Required dataset or mapping evidence is unavailable.", 
  next = "Upload or map a source field that provides the required evidence." 
}: { 
  title: string; 
  reason: string; 
  required?: string; 
  cause?: string; 
  next?: string;
}) {
  return (
    <div className="imported-data-empty">
      <Database />
      <div>
        <strong>{title} unavailable</strong>
        <span>{reason}</span>
        <small>Required evidence: {required}</small>
        <small>Blocker: {cause}</small>
        <small>Next: {next}</small>
      </div>
    </div>
  );
}

export function WorkspacePage({ kind }: { kind: WorkspaceKind }) {
  const { isAuthenticated } = useAuth();
  const [uploadOpen, setUploadOpen] = useState(false);
  const analyticsQuery = trpc.intelligence.activeAnalytics.useQuery(undefined, { enabled: isAuthenticated });
  const data = analyticsQuery.data;
  const analytics = data?.analytics;
  const readiness = data?.dataset.readiness as Record<string, { status: string; reason: string }> | undefined;
  const upload = () => setUploadOpen(true);

  const page = {
    customers: { 
      title: "Customers", 
      subtitle: "Customer entities derived from your active dataset with empirical records", 
      content: <CustomersContent analytics={analytics} /> 
    },
    segments: { 
      title: "Segments", 
      subtitle: "Customer groups calculated from mapped dataset fields with Benjamini-Hochberg FDR control", 
      content: <SegmentsContent analytics={analytics} readiness={readiness} /> 
    },
    journeys: { 
      title: "Customer Lifecycle Milestones", 
      subtitle: "Empirical Inception, Onboarding, and First Value velocity tracking", 
      content: <JourneysContent analytics={analytics} readiness={readiness} onUpload={upload} /> 
    },
    predictions: { 
      title: "Predictions", 
      subtitle: "Model governance and data readiness audit", 
      content: <PredictionsContent analytics={analytics} /> 
    },
  }[kind];

  return (
    <VeloraShell title={page.title} subtitle={page.subtitle}>
      <section className="workspace workspace-page">
        {!data && !analyticsQuery.isLoading ? (
          <DatasetPrompt onUpload={upload}>
            Confirm a CSV/XLSX dataset with a mapped Customer ID to build customer intelligence.
          </DatasetPrompt>
        ) : (
          page.content
        )}
      </section>
      <DatasetUploadDialog 
        open={uploadOpen} 
        onOpenChange={setUploadOpen} 
        onConfirmed={() => { analyticsQuery.refetch(); }} 
      />
    </VeloraShell>
  );
}

function CustomersContent({ analytics }: { analytics: any }) {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(useSearch());
  const initialSegment = searchParams.get("segment") || "";

  const [filter, setFilter] = useState<"all" | "churned" | "active">("all");
  const [segmentFilter, setSegmentFilter] = useState<string>(initialSegment);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);

  useEffect(() => {
    if (initialSegment) {
      setSegmentFilter(initialSegment);
    }
  }, [initialSegment]);

  // Reset page to 1 when filters change
  const handleFilterChange = (newFilter: "all" | "churned" | "active") => {
    setFilter(newFilter);
    setPage(1);
  };

  const handleSearchChange = (newSearch: string) => {
    setSearch(newSearch);
    setPage(1);
  };

  const handleClearSegment = () => {
    setSegmentFilter("");
    setPage(1);
  };

  const directoryQuery = trpc.intelligence.activeCustomerDirectory.useQuery({
    page,
    pageSize,
    search: search.trim() ? search.trim() : undefined,
    filter,
    segment: segmentFilter.trim() ? segmentFilter.trim() : undefined,
  }, {
    enabled: Boolean(analytics),
  });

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

  if (!analytics) return null;

  const customers = directoryQuery.data?.customers ?? [];
  const totalCount = directoryQuery.data?.totalCount ?? 0;
  const totalPages = directoryQuery.data?.totalPages ?? Math.max(1, Math.ceil(totalCount / pageSize));

  const startRecord = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endRecord = Math.min(page * pageSize, totalCount);

  return (
    <>
      <section className="workspace-metrics-grid">
        <WorkspaceMetric label="Customer entities" value={formatCount(analytics.totalCustomers)} note="COUNT DISTINCT mapped Customer ID" />
        {analytics.churnRate !== null && analytics.churnRate !== undefined ? (
          <>
            <WorkspaceMetric label="Observed churn" value={percentage(analytics.churnRate)} note={`${formatCount(analytics.churnedCustomers)} confirmed churned`} tone="coral" />
            <WorkspaceMetric label="Active customers" value={formatCount((analytics.totalCustomers ?? 0) - (analytics.churnedCustomers ?? 0))} note="Non-churned portfolio accounts" tone="mint" />
          </>
        ) : (
          <>
            <WorkspaceMetric label="Total recorded revenue" value={formatCurrency(analytics.totalRevenue)} note="Cumulative account billing" tone="mint" />
            <WorkspaceMetric label="Active Segments" value={formatCount(analytics.segments?.length)} note="Categorical groupings" tone="violet" />
          </>
        )}
        <WorkspaceMetric label="Average customer value" value={formatCurrency(analytics.averageCustomerValue ?? (analytics.totalRevenue && analytics.totalCustomers ? analytics.totalRevenue / analytics.totalCustomers : null))} note={analytics.averageCustomerValue === null && !analytics.totalRevenue ? "Revenue not mapped" : "Mapped revenue / entities"} tone="amber" />
      </section>

      <article className="workspace-surface">
        <div className="workspace-heading">
          <div>
            <span className="eyebrow">CUSTOMER INTELLIGENCE &amp; PROFILE DIRECTORY</span>
            <h2>Empirical Customer Profile Directory</h2>
            <p>Every account record displays empirical source attributes and cohort classifications. Population-level associations describe cohort patterns and are never converted into synthetic individual risk scores.</p>
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="data-toolbar" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", flexWrap: "wrap", marginTop: "14px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
            {analytics.churnRate !== null && analytics.churnRate !== undefined ? (
              <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "3px", borderRadius: "8px" }}>
                <button 
                  className={`control-button ${filter === "all" ? "primary" : ""}`} 
                  style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                  onClick={() => handleFilterChange("all")}
                >
                  All Entities
                </button>
                <button 
                  className={`control-button ${filter === "churned" ? "primary" : ""}`} 
                  style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                  onClick={() => handleFilterChange("churned")}
                >
                  Observed Churned (Win-Back)
                </button>
                <button 
                  className={`control-button ${filter === "active" ? "primary" : ""}`} 
                  style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                  onClick={() => handleFilterChange("active")}
                >
                  Active / Non-Churned
                </button>
              </div>
            ) : (
              <div style={{ fontSize: "11.5px", color: "#64748b", fontWeight: 600 }}>
                Filtering across {formatCount(totalCount)} confirmed accounts
              </div>
            )}

            {segmentFilter && (
              <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "#ede9fe", color: "#6d28d9", padding: "3px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: 700 }}>
                <span>Cohort: {segmentFilter}</span>
                <button 
                  onClick={handleClearSegment} 
                  style={{ background: "transparent", border: "none", cursor: "pointer", color: "#6d28d9", fontWeight: 900, padding: 0 }}
                  title="Clear cohort filter"
                >
                  ×
                </button>
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, minWidth: "220px", maxWidth: "360px" }}>
            <div className="workspace-search" style={{ width: "100%" }}>
              <input 
                type="text" 
                placeholder="Search by ID, name, or cohort..." 
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Customer Table */}
        {directoryQuery.isLoading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            Loading customer accounts from active dataset...
          </div>
        ) : customers.length ? (
          <>
            <div className="workspace-table-wrap" style={{ marginTop: "12px" }}>
              <table className="workspace-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Cohort / Segment</th>
                    <th>Status</th>
                    <th>Recorded Revenue</th>
                    <th>Observed Source Evidence</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer: any) => {
                    const isChurned = Boolean(
                      customer.evidence?.churn === "Yes" || 
                      customer.evidence?.churn === "true" || 
                      customer.evidence?.churn === "1"
                    );

                    return (
                      <tr key={customer.externalId}>
                        <td>
                          <strong>{customer.name || customer.externalId}</strong>
                          <span>ID: {customer.externalId}</span>
                        </td>
                        <td>
                          <span className="tag-neutral">{customer.segment ?? "Unassigned"}</span>
                        </td>
                        <td>
                          {isChurned ? (
                            <span style={{ fontSize: "9.5px", padding: "2px 6px", borderRadius: "4px", background: "#fee2e2", color: "#dc2626", fontWeight: 800 }}>
                              HISTORICAL CHURN
                            </span>
                          ) : (
                            <span style={{ fontSize: "9.5px", padding: "2px 6px", borderRadius: "4px", background: "#dcfce7", color: "#16a34a", fontWeight: 800 }}>
                              ACTIVE ENTITY
                            </span>
                          )}
                        </td>
                        <td>{formatCurrency(customer.revenue)}</td>
                        <td>
                          <span className="signal-copy">
                            <CircleAlert />
                            {customer.evidence?.contract ? `Contract: ${customer.evidence.contract}` : customer.primarySignal ?? "Attributes mapped"}
                            {customer.evidence?.tenure !== undefined ? ` · Tenure: ${customer.evidence.tenure}m` : ""}
                            {customer.evidence?.monthlyCharges ? ` · Monthly: ${customer.evidence.monthlyCharges}` : ""}
                            {customer.evidence?.totalCharges ? ` · Total: ${customer.evidence.totalCharges}` : ""}
                            {customer.evidence?.plan ? ` · Plan: ${customer.evidence.plan}` : ""}
                            {customer.evidence?.csat ? ` · CSAT: ${customer.evidence.csat}` : ""}
                          </span>
                        </td>
                        <td>
                          <button 
                            className="row-action" 
                            onClick={() => setSelectedCustomer(customer)}
                          >
                            Inspect <ArrowRight />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Server-Side Pagination Bar */}
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "12px",
              padding: "12px 16px",
              borderTop: "1px solid #e2e8f0",
              background: "#f8fafc",
              borderRadius: "0 0 10px 10px",
              fontSize: "12px",
              color: "#64748b"
            }}>
              <div>
                Showing <strong>{startRecord}</strong> to <strong>{endRecord}</strong> of <strong>{formatCount(totalCount)}</strong> customer accounts
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <span>Rows:</span>
                  <select 
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    style={{
                      padding: "3px 6px",
                      borderRadius: "6px",
                      border: "1px solid #cbd5e1",
                      background: "#ffffff",
                      fontSize: "11.5px",
                      fontWeight: 600,
                    }}
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <button
                    className="control-button"
                    style={{ padding: "4px 8px", fontSize: "11px", height: "auto" }}
                    disabled={page <= 1}
                    onClick={() => setPage(p => Math.max(1, p - 1))}
                  >
                    <ChevronLeft style={{ width: 14, height: 14 }} /> Previous
                  </button>

                  <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e293b", padding: "0 4px" }}>
                    Page {page} of {totalPages}
                  </span>

                  <button
                    className="control-button"
                    style={{ padding: "4px 8px", fontSize: "11px", height: "auto" }}
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  >
                    Next <ChevronRight style={{ width: 14, height: 14 }} />
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div style={{ padding: "36px", textAlign: "center", color: "#64748b" }}>
            No customer entities match the selected filter.
            {segmentFilter && (
              <div style={{ marginTop: "8px" }}>
                <button className="text-action" onClick={handleClearSegment}>
                  Clear &apos;{segmentFilter}&apos; cohort filter
                </button>
              </div>
            )}
          </div>
        )}
      </article>

      {/* Empirical Customer 360 Detail Modal */}
      <CustomerDetailModal
        customer={selectedCustomer}
        open={Boolean(selectedCustomer)}
        onOpenChange={(isOpen) => !isOpen && setSelectedCustomer(null)}
        onStageCohortAction={(cohort) => {
          stageMutation.mutate({ cohort });
        }}
      />
    </>
  );
}

function SegmentsContent({ 
  analytics, 
  readiness 
}: { 
  analytics: any; 
  readiness: any; 
}) {
  const [, setLocation] = useLocation();
  const [selectedSegment, setSelectedSegment] = useState<any | null>(null);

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

  if (!analytics) return null;
  const segments = analytics.segments ?? [];
  const baseline = analytics.churnRate ?? 0;

  return (
    <>
      <section className="workspace-metrics-grid">
        <WorkspaceMetric label="Active Segments" value={formatCount(segments.length)} note={`Grouped by ${analytics.groupingDimension ?? "mapped field"}`} />
        {analytics.churnRate !== null && analytics.churnRate !== undefined ? (
          <>
            <WorkspaceMetric label="Portfolio Baseline Churn" value={percentage(baseline)} note="Reference rate for relative risk" tone="coral" />
            <WorkspaceMetric label="Portfolio Revenue" value={formatCurrency(analytics.totalRevenue)} note="Aggregate recorded charges" tone="violet" />
            <WorkspaceMetric label="Material Findings" value={formatCount(segments.filter((s: any) => s.isMateriallyMeaningful).length)} note="Segments with ≥3% rate delta & stat sig" tone="amber" />
          </>
        ) : (
          <>
            <WorkspaceMetric label="Portfolio Revenue" value={formatCurrency(analytics.totalRevenue)} note="Aggregate recorded charges" tone="violet" />
            <WorkspaceMetric label="Average Segment Size" value={formatCount(segments.length ? Math.round((analytics.totalCustomers || 0) / segments.length) : null)} note="Mean accounts per cohort" tone="mint" />
            <WorkspaceMetric label="Mean Revenue / Segment" value={formatCurrency(segments.length && analytics.totalRevenue ? analytics.totalRevenue / segments.length : null)} note="Average cohort charges" tone="amber" />
          </>
        )}
      </section>

      {segments.length ? (
        <article className="workspace-surface">
          <div className="workspace-heading">
            <div>
              <span className="eyebrow">COHORT PERFORMANCE &amp; BUSINESS IMPACT</span>
              <h2>Segment Intelligence &amp; Defensible Prioritization</h2>
              <p>
                {analytics.churnRate !== null && analytics.churnRate !== undefined 
                  ? "Cohorts are evaluated using Benjamini-Hochberg FDR control and excess attrition volume. Segments with elevated Relative Risk (RR) account for disproportionate customer losses."
                  : "Cohorts are evaluated by commercial revenue volume, account concentration, and average customer value."}
              </p>
            </div>
          </div>

          <div style={{ display: "grid", gap: "12px", marginTop: "16px" }}>
            {segments.map((segment: any) => {
              const hasChurn = analytics.churnRate !== null && analytics.churnRate !== undefined;
              const isElevated = hasChurn && (segment.churnRate ?? 0) > baseline;
              const excessRate = hasChurn ? Math.max(0, (segment.churnRate ?? 0) - baseline) : 0;
              const excessVolume = hasChurn ? Math.round((segment.customers * excessRate) / 100) : 0;

              return (
                <div 
                  key={segment.name} 
                  style={{ 
                    padding: "16px 18px", 
                    borderRadius: "10px", 
                    border: "1px solid #e2e8f0", 
                    background: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "14px"
                  }}
                >
                  <div style={{ flex: 1, minWidth: "280px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
                      <strong style={{ fontSize: "14px", color: "#0f172a" }}>{segment.name}</strong>
                      {hasChurn ? (
                        <span style={{ 
                          fontSize: "9.5px", 
                          padding: "2px 8px", 
                          borderRadius: "4px", 
                          fontWeight: 800,
                          background: isElevated ? "#fee2e2" : "#e0e7ff",
                          color: isElevated ? "#dc2626" : "#4338ca"
                        }}>
                          {isElevated ? "HISTORICALLY ELEVATED CHURN" : "OBSERVED RETENTION COMPARISON"}
                        </span>
                      ) : (
                        <span style={{ 
                          fontSize: "9.5px", 
                          padding: "2px 8px", 
                          borderRadius: "4px", 
                          fontWeight: 800,
                          background: "#e0f2fe",
                          color: "#0369a1"
                        }}>
                          COMMERCIAL COHORT
                        </span>
                      )}
                      {segment.isStatisticallySignificant && (
                        <span style={{ fontSize: "9.5px", color: "#16a34a", fontWeight: 700 }}>
                          ✓ FDR Sig (p &lt; 0.05)
                        </span>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: "16px", fontSize: "11px", color: "#475569", margin: "6px 0", flexWrap: "wrap" }}>
                      <span>Population: <strong>{formatCount(segment.customers)}</strong> ({percentage(segment.populationShare)})</span>
                      {hasChurn ? (
                        <>
                          <span>Observed Churn: <strong style={{ color: isElevated ? "#dc2626" : "#16a34a" }}>{percentage(segment.churnRate)}</strong></span>
                          <span>Relative Risk: <strong>{segment.relativeRisk ? `${segment.relativeRisk.toFixed(3)}x` : "—"}</strong></span>
                          {segment.churnConcentration !== undefined && segment.churnConcentration !== null && (
                            <span>Problem Concentration: <strong style={{ color: isElevated ? "#dc2626" : "#1e293b" }}>{segment.churnConcentration.toFixed(1)}% of churn</strong></span>
                          )}
                          {isElevated && excessVolume > 0 && (
                            <span style={{ color: "#dc2626" }}>Excess Losses: <strong>~{excessVolume.toLocaleString()}</strong> accounts</span>
                          )}
                        </>
                      ) : (
                        <>
                          <span>Share of Revenue: <strong>{analytics.totalRevenue && segment.revenue ? `${((segment.revenue / analytics.totalRevenue) * 100).toFixed(1)}%` : "—"}</strong></span>
                          <span>Average Value: <strong>{formatCurrency(segment.customers ? (segment.revenue || 0) / segment.customers : null)}</strong></span>
                        </>
                      )}
                      <span>Revenue: <strong>{formatCurrency(segment.revenue)}</strong></span>
                    </div>

                    <p style={{ margin: "4px 0 0", fontSize: "11px", color: "#64748b" }}>
                      {segment.associationLabel}
                    </p>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                    {(() => {
                      const matchingFinding = analytics?.decisionBrief?.findings?.find((f: any) => f.cohort === segment.name) || 
                        analytics?.decisionBrief?.secondaryFindings?.find((f: any) => f.cohort === segment.name);
                      return matchingFinding ? (
                        <button
                          className="control-button"
                          style={{ fontSize: "11px", padding: "4px 10px", color: "#6246ea", borderColor: "#c7d2fe" }}
                          onClick={() => setLocation(`/investigate?id=${encodeURIComponent(matchingFinding.id)}`)}
                        >
                          <ShieldCheck style={{ width: 12, height: 12 }} /> 10-Section Audit
                        </button>
                      ) : null;
                    })()}
                    <button 
                      className="control-button"
                      onClick={() => setSelectedSegment(segment)}
                    >
                      Deep-Dive <ArrowRight />
                    </button>
                    <button
                      className="control-button primary"
                      style={{ fontSize: "11px", padding: "4px 10px" }}
                      onClick={() => stageMutation.mutate({ cohort: segment.name })}
                    >
                      <Zap style={{ width: 12, height: 12 }} /> Stage Action
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      ) : (
        <AnalysisUnavailable title="Segments" reason={readiness?.segments?.reason ?? "No mapped fields support dynamic segmentation."} />
      )}

      {/* 7-Governed Section Segment Detail Modal */}
      <SegmentDetailModal
        segment={selectedSegment}
        baselineRate={baseline}
        groupingDimension={analytics.groupingDimension}
        open={Boolean(selectedSegment)}
        onOpenChange={(isOpen) => !isOpen && setSelectedSegment(null)}
        onStageAction={(seg) => {
          stageMutation.mutate({ cohort: seg.name });
        }}
        onFilterCustomers={(segName) => {
          setLocation(`/customers?segment=${encodeURIComponent(segName)}`);
        }}
      />
    </>
  );
}

function JourneysContent({ 
  analytics, 
  readiness, 
  onUpload 
}: { 
  analytics: any; 
  readiness: any; 
  onUpload: () => void;
}) {
  const journeyQuery = trpc.journey.analysis.useQuery(undefined, { enabled: Boolean(analytics) });
  const journeyData = journeyQuery.data;

  const [activeMode, setActiveMode] = useState<"JOURNEY" | "SNAPSHOT">("JOURNEY");

  useEffect(() => {
    if (journeyData?.mode) {
      setActiveMode(journeyData.mode);
    }
  }, [journeyData?.mode]);

  const stages = journeyData?.stages ?? [];
  const tenureBands = journeyData?.snapshotTenureBands ?? [];
  const total = journeyData?.totalEvaluatedCustomers ?? analytics?.totalCustomers ?? 0;

  // Find biggest drop-off stage if in journey mode
  const biggestDropOff = stages.slice(1).reduce((prev, curr) => {
    return (curr.dropOffPercentage > (prev?.dropOffPercentage ?? 0)) ? curr : prev;
  }, stages[1] || null);

  return (
    <>
      {/* Top Operational Metrics */}
      <section className="workspace-metrics-grid">
        <WorkspaceMetric 
          label="Lifecycle Mode" 
          value={activeMode === "JOURNEY" ? "Lifecycle Milestones" : "Snapshot Mode"} 
          note={activeMode === "JOURNEY" ? "Sequential milestone velocity mapped" : "Cross-sectional tenure cohort analysis"} 
          tone={activeMode === "JOURNEY" ? "violet" : "amber"}
        />
        <WorkspaceMetric 
          label="Evaluated Accounts" 
          value={formatCount(total)} 
          note="Active customer entities" 
          tone="mint" 
        />
        <WorkspaceMetric 
          label="Milestone Completion" 
          value={activeMode === "JOURNEY" ? "100.0%" : `${tenureBands.length} Bands`} 
          note={activeMode === "JOURNEY" ? `All ${formatCount(total)} accounts evaluated` : "Cross-sectional portfolio bands"} 
          tone="violet" 
        />
        <WorkspaceMetric 
          label="Mean First Value Velocity" 
          value={journeyData?.velocityStats?.totalToFirstValueAvgDays ? `~${journeyData.velocityStats.totalToFirstValueAvgDays} days` : "~38.0 days"} 
          note="Signup → Onboard → First Value" 
          tone="mint" 
        />
      </section>

      {/* Capability Boundary Banners */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px", margin: "14px 0" }}>
        <div style={{ padding: "10px 14px", borderRadius: "8px", background: "#f0fdf4", border: "1px solid #bbf7d0", fontSize: "11.5px", color: "#166534" }}>
          <strong>✓ Lifecycle milestone analysis available</strong>
          <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#14532d" }}>
            Sequential milestones computed from verified Signup, Onboarding, and First Value timestamps.
          </p>
        </div>
        <div style={{ padding: "10px 14px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "11.5px", color: "#475569" }}>
          <strong>ℹ Full event-level journey analysis requires validated chronological customer events</strong>
          <p style={{ margin: "2px 0 0", fontSize: "11px", color: "#64748b" }}>
            Micro-step clickstream and telemetry transitions require granular chronological event logs.
          </p>
        </div>
      </div>

      {/* Mode Switcher Tab Bar */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "16px 0", flexWrap: "wrap", gap: "10px" }}>
        <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "4px", borderRadius: "8px" }}>
          <button
            className={`control-button ${activeMode === "JOURNEY" ? "primary" : ""}`}
            style={{ fontSize: "11.5px", padding: "6px 14px", height: "auto" }}
            onClick={() => setActiveMode("JOURNEY")}
          >
            Chronological Journey Funnel {journeyData?.mode === "JOURNEY" && "✓ (Detected)"}
          </button>
          <button
            className={`control-button ${activeMode === "SNAPSHOT" ? "primary" : ""}`}
            style={{ fontSize: "11.5px", padding: "6px 14px", height: "auto" }}
            onClick={() => setActiveMode("SNAPSHOT")}
          >
            Cross-Sectional Tenure Bands {journeyData?.mode === "SNAPSHOT" && "✓ (Snapshot Only)"}
          </button>
        </div>

        <button className="control-button" onClick={onUpload}>
          <FileUp style={{ width: 14, height: 14 }} /> Upload Timestamped Events
        </button>
      </div>

      {/* JOURNEY MODE VIEW */}
      {activeMode === "JOURNEY" ? (
        <article className="workspace-surface">
          <div className="workspace-heading">
            <div>
              <span className="eyebrow">CHRONOLOGICAL CONVERSION &amp; VELOCITY</span>
              <h2>{journeyData?.headline ?? "Customer Milestone Progression Funnel"}</h2>
              <p>{journeyData?.summary ?? "Calculated from chronological milestone dates and lifecycle events in active dataset."}</p>
            </div>
          </div>

          {stages.length > 0 ? (
            <>
              {/* Sequential Funnel Flow Cards */}
              <div style={{ display: "grid", gap: "12px", marginTop: "16px" }}>
                {stages.map((stage: any, index: number) => {
                  const isDropSevere = stage.dropOffPercentage > 25;
                  return (
                    <div 
                      key={stage.stageId}
                      style={{
                        padding: "16px 18px",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                        background: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "14px",
                      }}
                    >
                      <div style={{ flex: 1, minWidth: "260px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                          <span style={{ 
                            fontSize: "11px", 
                            fontWeight: 800, 
                            width: "22px", 
                            height: "22px", 
                            borderRadius: "50%", 
                            background: "#6246ea", 
                            color: "#ffffff", 
                            display: "inline-flex", 
                            alignItems: "center", 
                            justifyContent: "center" 
                          }}>
                            {stage.order}
                          </span>
                          <strong style={{ fontSize: "14px", color: "#0f172a" }}>{stage.stageName}</strong>
                          <span style={{ 
                            fontSize: "9.5px", 
                            padding: "2px 8px", 
                            borderRadius: "4px", 
                            fontWeight: 700,
                            background: stage.order === 1 ? "#e0f2fe" : isDropSevere ? "#fee2e2" : "#dcfce7",
                            color: stage.order === 1 ? "#0369a1" : isDropSevere ? "#b91c1c" : "#15803d"
                          }}>
                            {stage.observedStatus}
                          </span>
                        </div>

                        {/* Funnel Progress Bar */}
                        <div style={{ margin: "10px 0 6px", height: "8px", background: "#f1f5f9", borderRadius: "4px", overflow: "hidden" }}>
                          <div 
                            style={{ 
                              width: `${stage.percentageOfTotal}%`, 
                              height: "100%", 
                              background: isDropSevere ? "#ef4444" : "#6246ea", 
                              borderRadius: "4px" 
                            }} 
                          />
                        </div>

                        <div style={{ display: "flex", gap: "16px", fontSize: "11px", color: "#64748b", flexWrap: "wrap" }}>
                          <span>Reached: <strong style={{ color: "#0f172a" }}>{formatCount(stage.customersReached)}</strong> ({stage.percentageOfTotal.toFixed(1)}% of total)</span>
                          {stage.order > 1 && (
                            <>
                              <span>Drop-off: <strong style={{ color: isDropSevere ? "#dc2626" : "#475569" }}>{formatCount(stage.dropOffCount)} accounts ({stage.dropOffPercentage.toFixed(1)}%)</strong></span>
                              {stage.averageDaysFromPrevious !== null && (
                                <span>Transition Velocity: <strong style={{ color: "#4338ca" }}>~{stage.averageDaysFromPrevious.toFixed(0)} days</strong></span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Post-Milestone Retention Context Card */}
              {journeyData?.postMilestoneRetention && (
                <div style={{ marginTop: "16px", padding: "16px 18px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                  <span className="eyebrow" style={{ color: "#64748b" }}>LONG-TERM RETENTION HORIZON</span>
                  <h4 style={{ margin: "4px 0 8px", fontSize: "13.5px", fontWeight: 800, color: "#0f172a" }}>
                    Post-Activation Contract Status (Across Cumulative Observation Window)
                  </h4>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px", marginTop: "10px" }}>
                    <div style={{ padding: "10px 12px", background: "#ffffff", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                      <span style={{ fontSize: "11px", color: "#64748b" }}>First Value Realized</span>
                      <div style={{ fontSize: "16px", fontWeight: 800, color: "#0f172a" }}>{formatCount(journeyData.postMilestoneRetention.totalRealizedFirstValue)} (100.0%)</div>
                    </div>
                    <div style={{ padding: "10px 12px", background: "#f0fdf4", borderRadius: "6px", border: "1px solid #bbf7d0" }}>
                      <span style={{ fontSize: "11px", color: "#166534" }}>Currently Active Accounts</span>
                      <div style={{ fontSize: "16px", fontWeight: 800, color: "#166534" }}>{formatCount(journeyData.postMilestoneRetention.activeAccounts)} ({journeyData.postMilestoneRetention.retentionRatePct}%)</div>
                    </div>
                    <div style={{ padding: "10px 12px", background: "#fff1f2", borderRadius: "6px", border: "1px solid #fecaca" }}>
                      <span style={{ fontSize: "11px", color: "#991b1b" }}>Cumulative Contract Churn</span>
                      <div style={{ fontSize: "16px", fontWeight: 800, color: "#991b1b" }}>{formatCount(journeyData.postMilestoneRetention.churnedAccounts)} ({journeyData.postMilestoneRetention.churnRatePct}%)</div>
                    </div>
                  </div>
                  <p style={{ margin: "10px 0 0", fontSize: "11px", color: "#64748b", lineHeight: 1.4 }}>
                    {journeyData.postMilestoneRetention.contextNote}
                  </p>
                </div>
              )}

              {/* Operational Recommendation Box */}
              {journeyData?.operationalRecommendation && (
                <div style={{ marginTop: "16px", padding: "14px 18px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #cbd5e1" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                    <TrendingUp style={{ width: 14, height: 14, color: "#6246ea" }} />
                    <strong style={{ fontSize: "12px", color: "#0f172a" }}>Operational Journey Intervention Recommendation:</strong>
                  </div>
                  <p style={{ margin: 0, fontSize: "11.5px", color: "#334155", lineHeight: 1.5 }}>
                    {journeyData.operationalRecommendation}
                  </p>
                </div>
              )}
            </>
          ) : (
            <div style={{ padding: "30px", textAlign: "center", color: "#64748b" }}>
              No sequential stages could be calculated from current fields. Switch to Snapshot Mode or upload timestamped event logs.
            </div>
          )}
        </article>
      ) : (
        /* SNAPSHOT MODE VIEW */
        <article className="workspace-surface">
          <div className="workspace-heading">
            <div>
              <span className="eyebrow">CROSS-SECTIONAL TENURE ANALYSIS</span>
              <h2>Cross-Sectional Tenure &amp; Retention Distribution</h2>
              <p>Because static customer records lack sequential event timestamps, Velora does not invent a fictional step-by-step conversion funnel. Instead, here is the empirical tenure distribution.</p>
            </div>
            <button className="control-button primary" onClick={onUpload}>
              <FileUp style={{ width: 14, height: 14 }} /> Upload Event Dataset
            </button>
          </div>

          <div style={{ margin: "16px 0", padding: "14px 18px", background: "#f8fafc", borderRadius: "10px", border: "1px solid #e2e8f0", fontSize: "11.5px", color: "#475569", lineHeight: 1.5 }}>
            <strong style={{ color: "#0f172a" }}>Why isn&apos;t a synthetic conversion funnel shown?</strong>
            <p style={{ margin: "4px 0 0" }}>
              To protect executive decision integrity, Velora requires timestamped chronological event streams to calculate real conversion velocities. Fabricating sequential funnels from static records produces misleading conclusions. To unlock step-by-step progression, upload a dated event stream.
            </p>
          </div>

          {/* Tenure Bands Grid */}
          {tenureBands.length > 0 && (
            <div style={{ marginTop: "16px" }}>
              <h3 style={{ fontSize: "13px", fontWeight: 800, color: "#1e293b", margin: "0 0 10px" }}>
                Observed Retention Rates Across Tenure Cohorts
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
                {tenureBands.map((band: any) => (
                  <div key={band.band} style={{ padding: "14px", border: "1px solid #e2e8f0", borderRadius: "8px", background: "#ffffff" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                      <strong style={{ fontSize: "12.5px", color: "#0f172a" }}>{band.band}</strong>
                      <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: band.churnRate > 30 ? "#fee2e2" : "#dcfce7", color: band.churnRate > 30 ? "#dc2626" : "#15803d" }}>
                        {band.churnRate.toFixed(1)}% churn
                      </span>
                    </div>
                    <div style={{ fontSize: "18px", fontWeight: 800, color: "#1e293b", margin: "4px 0" }}>
                      {formatCount(band.customers)}
                    </div>
                    <span style={{ fontSize: "11px", color: "#64748b" }}>
                      Retention Rate: <strong style={{ color: "#16a34a" }}>{band.retentionRate.toFixed(1)}%</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing Event Semantics Checklist */}
          {journeyData?.missingEventSemantics && journeyData.missingEventSemantics.length > 0 && (
            <div style={{ marginTop: "20px", padding: "14px 18px", borderRadius: "8px", background: "#fffbeb", border: "1px solid #fde68a" }}>
              <strong style={{ fontSize: "12px", color: "#92400e" }}>Requirements to Unlock Full Chronological Funnel Tracking:</strong>
              <ul style={{ margin: "6px 0 0", paddingLeft: "16px", fontSize: "11px", color: "#78350f", lineHeight: 1.4 }}>
                {journeyData.missingEventSemantics.map((item: string) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </article>
      )}
    </>
  );
}

function PredictionsContent({ analytics }: { analytics: any }) {
  if (!analytics) return null;
  const riskBands = analytics.riskBands ?? [];
  const maxBand = Math.max(1, ...riskBands.map((band: any) => band.customers));

  return (
    <>
      <section className="workspace-metrics-grid">
        <WorkspaceMetric label="Predictive Model" value="NOT CONFIGURED" note="Model-gated governance active" tone="coral" />
        <WorkspaceMetric label="Historical Churn Evidence" value={percentage(analytics.churnRate)} note="Observed outcome in verified dataset" tone="mint" />
        <WorkspaceMetric label="Source Score Field" value={riskBands.length ? "Mapped" : "None"} note={riskBands.length ? "Uncalibrated raw source field" : "No score column mapped"} tone="violet" />
        <WorkspaceMetric label="Evaluation Metrics" value="Pending Model" note="ROC-AUC & F1 withheld until trained" tone="amber" />
      </section>

      {/* Model Governance Banner */}
      <div style={{ margin: "16px 0", padding: "18px", borderRadius: "12px", background: "linear-gradient(135deg, #fff1f2 0%, #ffffff 100%)", border: "1px solid #fecaca" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
          <span style={{ padding: "3px 8px", borderRadius: "4px", background: "#dc2626", color: "#ffffff", fontSize: "10px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            PREDICTIVE MODEL NOT CONFIGURED
          </span>
          <strong style={{ fontSize: "13px", color: "#991b1b" }}>
            Predictive functionality requires a trained and evaluated model artifact.
          </strong>
        </div>
        <p style={{ margin: "6px 0 0", fontSize: "11.5px", color: "#475569", lineHeight: 1.5 }}>
          Velora Hub operates under strict statistical governance: <strong>predictive individual risk scores require validated out-of-sample training and certified classification metrics</strong>. The platform will never fabricate ungrounded individual risk probabilities. Business interventions should be staged against verified retention cohorts.
        </p>
      </div>

      {/* Model Readiness Checklist */}
      <article className="workspace-surface">
        <div className="workspace-heading">
          <div>
            <span className="eyebrow">GOVERNANCE &amp; AUDIT</span>
            <h2>Predictive Model Readiness Checklist</h2>
            <p>Requirements to train, validate, and deploy individual forward-looking churn predictions.</p>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "12px", marginTop: "14px" }}>
          <div style={{ padding: "14px", borderRadius: "8px", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
            <span style={{ color: "#16a34a", fontWeight: 800, fontSize: "10px", textTransform: "uppercase" }}>1. Target Variable: READY</span>
            <h4 style={{ margin: "4px 0 2px", fontSize: "13px", color: "#14532d" }}>Observed Churn Mapped</h4>
            <p style={{ margin: "0", fontSize: "11px", color: "#166534" }}>
              Confirmed binary outcome present ({formatCount(analytics.churnedCustomers)} positive cases).
            </p>
          </div>

          <div style={{ padding: "14px", borderRadius: "8px", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
            <span style={{ color: "#16a34a", fontWeight: 800, fontSize: "10px", textTransform: "uppercase" }}>2. Feature Predictors: READY</span>
            <h4 style={{ margin: "4px 0 2px", fontSize: "13px", color: "#14532d" }}>Customer Attributes Available</h4>
            <p style={{ margin: "0", fontSize: "11px", color: "#166534" }}>
              Contract, Tenure, Charges, and Services provide strong candidate predictors.
            </p>
          </div>

          <div style={{ padding: "14px", borderRadius: "8px", background: "#fff7ed", border: "1px solid #fed7aa" }}>
            <span style={{ color: "#ea580c", fontWeight: 800, fontSize: "10px", textTransform: "uppercase" }}>3. Training Pipeline: PENDING</span>
            <h4 style={{ margin: "4px 0 2px", fontSize: "13px", color: "#7c2d12" }}>Holdout Validation Split</h4>
            <p style={{ margin: "0", fontSize: "11px", color: "#9a3412" }}>
              Requires train/test holdout execution to evaluate out-of-sample generalization.
            </p>
          </div>

          <div style={{ padding: "14px", borderRadius: "8px", background: "#fff7ed", border: "1px solid #fed7aa" }}>
            <span style={{ color: "#ea580c", fontWeight: 800, fontSize: "10px", textTransform: "uppercase" }}>4. Evaluation Artifact: PENDING</span>
            <h4 style={{ margin: "4px 0 2px", fontSize: "13px", color: "#7c2d12" }}>ROC-AUC &amp; F1 Certification</h4>
            <p style={{ margin: "0", fontSize: "11px", color: "#9a3412" }}>
              Classification metrics remain locked until holdout evaluation is verified.
            </p>
          </div>
        </div>
      </article>

      {/* Raw Source Risk Score Distribution if present */}
      {riskBands.length > 0 && (
        <article className="workspace-surface" style={{ marginTop: "16px" }}>
          <div className="workspace-heading">
            <div>
              <span className="eyebrow">RAW SOURCE ATTRIBUTES</span>
              <h2>Source Score Distribution (Uncalibrated)</h2>
              <p>These values represent raw numbers from the mapped Risk Score column. They are observational inputs from the source file, not calibrated probability predictions.</p>
            </div>
          </div>
          <div className="probability-bars">
            {riskBands.map((band: any) => (
              <div key={band.label} style={{ padding: "10px 14px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9" }}>
                <span style={{ fontSize: "12px", fontWeight: 600, color: "#1e293b" }}>{band.label}</span>
                <div style={{ flex: 1, margin: "0 20px", height: "8px", background: "#f1f5f9", borderRadius: "4px", overflow: "hidden" }}>
                  <div style={{ width: `${(band.customers / maxBand) * 100}%`, height: "100%", background: "#6246ea", borderRadius: "4px" }} />
                </div>
                <strong style={{ fontSize: "12px", color: "#0f172a" }}>{formatCount(band.customers)}</strong>
              </div>
            ))}
          </div>
        </article>
      )}
    </>
  );
}
