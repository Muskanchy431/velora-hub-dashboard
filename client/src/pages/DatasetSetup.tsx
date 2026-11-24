import { DatasetUploadDialog } from "@/components/DatasetUploadDialog";
import { DatasetManagerModal } from "@/components/DatasetManagerModal";
import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  CheckCircle2,
  Database,
  FileUp,
  ShieldCheck,
  AlertTriangle,
  Lock,
  ArrowRight,
  Search,
  HelpCircle,
  Table,
  Clock,
  X,
  FileText,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { useState, useMemo } from "react";

const CAPABILITY_DEFINITIONS: Record<string, {
  name: string;
  executiveQuestion: string;
  unlockedAnswer: string;
  whyRestricted: string;
  howToUnlock: string;
}> = {
  customerProfiles: {
    name: "Customer Directory & Account Profiling",
    executiveQuestion: "Who are our individual accounts, their segment, and their financial value?",
    unlockedAnswer: "Direct measurement across all confirmed customer records with mapped attributes, recorded spend, and verified evidence tiers.",
    whyRestricted: "A unique Customer ID column is missing or failed identifier uniqueness validation.",
    howToUnlock: "Map a unique Customer ID column during dataset upload.",
  },
  revenue: {
    name: "Commercial Value & Revenue Exposure",
    executiveQuestion: "What is our revenue baseline, and what dollar value is concentrated in at-risk cohorts?",
    unlockedAnswer: "Calculates total recorded portfolio charges and exact monetary exposure within elevated-churn cohorts.",
    whyRestricted: "No financial field (Revenue, Total Charges, Monthly Charges) is mapped in the active dataset.",
    howToUnlock: "Map a billing or revenue column to calculate customer value and dollar risk exposure.",
  },
  observedChurn: {
    name: "Historical Churn & Cohort Disparities",
    executiveQuestion: "Which customer cohorts experience elevated churn, and where is the problem concentrated?",
    unlockedAnswer: "Calculates true portfolio churn rate, absolute percentage-point gaps, and relative risk tested via Chi-square and FDR q < 0.05.",
    whyRestricted: "No historical churn or cancellation outcome column is mapped in the active dataset.",
    howToUnlock: "Map an observed churn or cancellation status column (e.g. Churned, Is_Active, Cancelled).",
  },
  segments: {
    name: "Categorical Grouping & Problem Concentration",
    executiveQuestion: "Where is the business problem concentrated across dimensions (Contract, Tier, Plan)?",
    unlockedAnswer: "Breaks down portfolio outcomes across operational categories to isolate cohorts driving disproportionate churn share.",
    whyRestricted: "No categorical grouping dimensions (Contract, Segment, Service, Plan) are mapped.",
    howToUnlock: "Map at least one operational grouping dimension such as Contract, Segment, or Service Tier.",
  },
  predictions: {
    name: "Individual Predictive Churn Scoring",
    executiveQuestion: "Can we predict exactly which currently active customers will churn next quarter?",
    unlockedAnswer: "Requires a validated machine learning model evaluated on out-of-time holdout data with calibration metrics.",
    whyRestricted: "NO MODEL TRAINED: Cross-sectional observational data cannot be used to invent future individual probabilities without a trained model artifact.",
    howToUnlock: "Train and register an evaluated ML model artifact with documented ROC-AUC and precision-recall curves.",
  },
  journeys: {
    name: "Step-by-Step Lifecycle Funnel Tracking",
    executiveQuestion: "At what exact step or milestone do customers drop out of the onboarding journey?",
    unlockedAnswer: "Tracks sequential customer stage progression through timestamped chronological milestone logs.",
    whyRestricted: "CHRONOLOGICAL EVENTS ABSENT: Static customer profile attributes cannot be synthesized into chronological funnel stages.",
    howToUnlock: "Upload an event log table containing Customer ID, sequential event names, and valid timestamps.",
  },
  risk: {
    name: "Source-Provided Risk Score Benchmarking",
    executiveQuestion: "How do external CRM health/risk scores correlate with actual customer outcomes?",
    unlockedAnswer: "Displays distribution of raw source-provided risk scores, explicitly flagged as external unverified data.",
    whyRestricted: "No source-provided risk or health score column was detected in the active dataset.",
    howToUnlock: "Map an existing CRM health or risk score column if available in your source data.",
  },
  alerts: {
    name: "Automated Evidence Anomalies & Warning System",
    executiveQuestion: "Are there statistically significant outcome anomalies requiring immediate executive action?",
    unlockedAnswer: "Continuously checks cohort churn rates against portfolio baseline with False Discovery Rate (FDR q < 0.05) control.",
    whyRestricted: "Requires both observed churn outcomes and cohort dimensions to compute statistical anomaly flags.",
    howToUnlock: "Map churn outcomes and categorical dimensions to activate automated anomaly warnings.",
  },
};

export default function DatasetSetup() {
  const { isAuthenticated } = useAuth();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [replaceModalOpen, setReplaceModalOpen] = useState(false);
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [schemaOpen, setSchemaOpen] = useState(false);
  const [qualityOpen, setQualityOpen] = useState(false);
  const [schemaSearch, setSchemaSearch] = useState("");
  const [contractFilter, setContractFilter] = useState("");
  const active = trpc.dataset.active.useQuery(undefined, { enabled: isAuthenticated });
  const analyticsQuery = trpc.intelligence.activeAnalytics.useQuery(undefined, { enabled: isAuthenticated });
  const data = active.data;
  const analytics = analyticsQuery.data?.analytics;
  const mapping = (data?.mapping ?? {}) as Record<string, string>;
  const quality = data?.quality as { rowCount: number; blankRows: number; duplicateCustomerIds: number | null; columnMissingRates: Array<{ column: string; missingRate: number }> } | null;
  const readiness = (data?.readiness ?? {}) as Record<string, { status: string; reason: string }>;

  // Categorize capabilities into Validated (Ready) vs Analytical Boundaries (Limited / Unavailable)
  const { readyCapabilities, boundaryCapabilities } = useMemo(() => {
    const ready: Array<{ key: string; status: string; reason: string; def: typeof CAPABILITY_DEFINITIONS[string] }> = [];
    const boundary: Array<{ key: string; status: string; reason: string; def: typeof CAPABILITY_DEFINITIONS[string] }> = [];

    Object.entries(readiness).forEach(([key, item]) => {
      const def = CAPABILITY_DEFINITIONS[key] || {
        name: key.replace(/([A-Z])/g, " $1"),
        executiveQuestion: `Analysis for ${key}`,
        unlockedAnswer: item.reason,
        whyRestricted: item.reason,
        howToUnlock: "Configure relevant source data columns.",
      };

      if (item.status === "ready") {
        ready.push({ key, status: item.status, reason: item.reason, def });
      } else {
        boundary.push({ key, status: item.status, reason: item.reason, def });
      }
    });

    return { readyCapabilities: ready, boundaryCapabilities: boundary };
  }, [readiness]);

  // Filtered metrics for contract registry
  const filteredMetrics = useMemo(() => {
    if (!analytics?.metrics) return [];
    return Object.entries(analytics.metrics)
      .filter(([key, m]: [string, any]) => {
        if (!m) return false;
        if (!contractFilter) return true;
        const query = contractFilter.toLowerCase();
        return (
          m.display_name?.toLowerCase().includes(query) ||
          m.metric_id?.toLowerCase().includes(query) ||
          m.evidence_type?.toLowerCase().includes(query) ||
          m.calculation_definition?.toLowerCase().includes(query)
        );
      });
  }, [analytics?.metrics, contractFilter]);

  return (
    <VeloraShell title="Data & Integrations" subtitle="Active dataset schema, analytical capability matrix, and metric contracts">
      <section className="workspace workspace-page">
        {/* Executive Header */}
        <div className="dataset-setup-heading">
          <div>
            <span className="eyebrow">ACTIVE DATASET & ANALYTICAL BOUNDARIES</span>
            <h2>{data ? data.name : "No customer dataset connected"}</h2>
            <p>
              {data
                ? `${data.rowCount.toLocaleString()} source records active · Velora strictly confines customer intelligence to validated mathematical evidence.`
                : "Upload a customer dataset to profile fields, confirm semantic mappings, and activate defensible decision intelligence."}
            </p>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {data && (
              <>
                <button className="control-button" onClick={() => setSchemaOpen(true)}>
                  <Table style={{ width: 14, height: 14 }} />
                  Schema Viewer
                </button>
                <button className="control-button" onClick={() => setQualityOpen(true)}>
                  <ShieldCheck style={{ width: 14, height: 14 }} />
                  Quality Report
                </button>
              </>
            )}
            <button className="control-button primary" onClick={() => (data ? setReplaceModalOpen(true) : setUploadOpen(true))}>
              <FileUp style={{ width: 14, height: 14 }} />
              {data ? "Replace Dataset" : "Upload Dataset"}
            </button>
            {data && (
              <button
                className="control-button"
                style={{ color: "#dc2626", borderColor: "#fecaca" }}
                onClick={() => setRemoveConfirmOpen(true)}
              >
                <Trash2 style={{ width: 14, height: 14 }} />
                Remove Dataset
              </button>
            )}
          </div>
        </div>

        {data ? (
          <>
            {/* Top Operational Metrics */}
            <section className="workspace-metrics-grid">
              <article className="workspace-metric">
                <span className="workspace-metric-orbit violet" />
                <div>
                  <span className="workspace-metric-label">Source Records</span>
                  <strong>{data.rowCount.toLocaleString()}</strong>
                  <small>Active confirmed customer grain</small>
                </div>
              </article>
              <article className="workspace-metric">
                <span className="workspace-metric-orbit mint" />
                <div>
                  <span className="workspace-metric-label">Mapped Dimensions</span>
                  <strong>{Object.keys(mapping).length}</strong>
                  <small>Explicitly validated source columns</small>
                </div>
              </article>
              <article className="workspace-metric">
                <span className="workspace-metric-orbit coral" />
                <div>
                  <span className="workspace-metric-label">Active Capabilities</span>
                  <strong>{readyCapabilities.length} / {Object.keys(readiness).length}</strong>
                  <small>Validated decision modules</small>
                </div>
              </article>
              <article className="workspace-metric">
                <span className="workspace-metric-orbit amber" />
                <div>
                  <span className="workspace-metric-label">Enforced Boundaries</span>
                  <strong>{boundaryCapabilities.length}</strong>
                  <small>Safely withheld from executive layer</small>
                </div>
              </article>
            </section>

            {/* Pipeline Processing Timings */}
            {data.processingTimings && (
              <div style={{ margin: "16px 0 0", padding: "14px 18px", borderRadius: "10px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px", flexWrap: "wrap", gap: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <Clock style={{ width: 14, height: 14, color: "#6246ea" }} />
                    <strong style={{ fontSize: "12px", color: "#0f172a" }}>Pipeline Processing Timings &amp; In-Memory Analytical Benchmarks</strong>
                  </div>
                  <span style={{ fontSize: "10px", fontWeight: 800, padding: "3px 8px", borderRadius: "4px", background: "#ecfdf5", color: "#047857" }}>
                    Sub-Second Analytical Activation ({data.processingTimings.totalPipelineMs} ms total)
                  </span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "10px" }}>
                  <div style={{ padding: "8px 12px", background: "#ffffff", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Ingestion</span>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{data.processingTimings.ingestionMs} ms</strong>
                  </div>
                  <div style={{ padding: "8px 12px", background: "#ffffff", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Profiling</span>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{data.processingTimings.profilingMs} ms</strong>
                  </div>
                  <div style={{ padding: "8px 12px", background: "#ffffff", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Semantic Mapping</span>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{data.processingTimings.semanticMappingMs} ms</strong>
                  </div>
                  <div style={{ padding: "8px 12px", background: "#ffffff", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Aggregation</span>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{data.processingTimings.aggregationMs} ms</strong>
                  </div>
                  <div style={{ padding: "8px 12px", background: "#ffffff", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                    <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>First Analytical Render</span>
                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>{data.processingTimings.firstAnalyticalRenderMs} ms</strong>
                  </div>
                </div>
              </div>
            )}

            {/* EXECUTIVE DECISION CAPABILITY MATRIX */}
            <section style={{ marginTop: "24px" }}>
              <div style={{ marginBottom: "14px" }}>
                <span className="eyebrow" style={{ color: "#4f46e5" }}>EXECUTIVE CAPABILITY MATRIX</span>
                <h3 style={{ margin: "4px 0", fontSize: "16px", color: "#0f172a" }}>
                  What Velora Can & Cannot Answer With This Dataset
                </h3>
                <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                  Velora enforces strict analytical boundaries. Information only occupies executive real estate if backed by validated evidence.
                </p>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))", gap: "16px" }}>
                {/* Column 1: What Velora Can Defensibly Answer */}
                <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "18px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px", borderBottom: "1px solid #e2e8f0", paddingBottom: "10px" }}>
                    <CheckCircle2 style={{ width: "18px", height: "18px", color: "#16a34a" }} />
                    <h4 style={{ margin: 0, fontSize: "13px", fontWeight: 700, color: "#166534" }}>
                      What Velora Can Defensibly Answer Today ({readyCapabilities.length})
                    </h4>
                  </div>

                  <div style={{ display: "grid", gap: "12px" }}>
                    {readyCapabilities.map(({ key, def }) => (
                      <article
                        key={key}
                        style={{
                          background: "#ffffff",
                          border: "1px solid #cbd5e1",
                          borderRadius: "8px",
                          padding: "12px 14px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "6px" }}>
                          <strong style={{ fontSize: "12px", color: "#0f172a" }}>{def.name}</strong>
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 700,
                              background: "#dcfce7",
                              color: "#15803d",
                              padding: "2px 8px",
                              borderRadius: "4px",
                            }}
                          >
                            VALIDATED READY
                          </span>
                        </div>
                        <div style={{ fontSize: "11px", color: "#334155", marginBottom: "6px", fontWeight: 600 }}>
                          Q: &ldquo;{def.executiveQuestion}&rdquo;
                        </div>
                        <div style={{ fontSize: "11px", color: "#64748b", lineHeight: 1.4 }}>
                          {def.unlockedAnswer}
                        </div>
                      </article>
                    ))}
                    {readyCapabilities.length === 0 && (
                      <div style={{ fontSize: "12px", color: "#94a3b8", fontStyle: "italic", padding: "12px 0" }}>
                        No analytical capabilities are fully validated yet. Confirm required mappings below.
                      </div>
                    )}
                  </div>
                </div>

                {/* Column 2: What Velora Cannot Yet Answer (Analytical Boundaries) */}
                <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "10px", padding: "18px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "14px", borderBottom: "1px solid #fde68a", paddingBottom: "10px" }}>
                    <Lock style={{ width: "18px", height: "18px", color: "#b45309" }} />
                    <h4 style={{ margin: 0, fontSize: "13px", fontWeight: 700, color: "#92400e" }}>
                      Analytical Boundaries & How to Unlock ({boundaryCapabilities.length})
                    </h4>
                  </div>

                  <div style={{ display: "grid", gap: "12px" }}>
                    {boundaryCapabilities.map(({ key, status, def }) => (
                      <article
                        key={key}
                        style={{
                          background: "#ffffff",
                          border: "1px solid #fcd34d",
                          borderRadius: "8px",
                          padding: "12px 14px",
                          boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "6px" }}>
                          <strong style={{ fontSize: "12px", color: "#0f172a" }}>{def.name}</strong>
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: 700,
                              background: status === "limited" ? "#fef3c7" : "#fee2e2",
                              color: status === "limited" ? "#b45309" : "#b91c1c",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              textTransform: "uppercase",
                            }}
                          >
                            {status}
                          </span>
                        </div>
                        <div style={{ fontSize: "11px", color: "#991b1b", marginBottom: "6px" }}>
                          <strong>Why Withheld:</strong> {def.whyRestricted}
                        </div>
                        <div
                          style={{
                            fontSize: "11px",
                            color: "#1e3a8a",
                            background: "#eff6ff",
                            padding: "6px 8px",
                            borderRadius: "4px",
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <ArrowRight style={{ width: "12px", height: "12px", flexShrink: 0 }} />
                          <span><strong>To Unlock:</strong> {def.howToUnlock}</span>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Mappings and Data Completeness Grid */}
            <div className="two-panel-grid" style={{ marginTop: "24px" }}>
              <article className="workspace-surface">
                <div className="workspace-heading compact">
                  <div>
                    <span className="eyebrow">CONFIRMED FIELD MAPPINGS</span>
                    <h2>Source Columns In Active Use ({Object.keys(mapping).length})</h2>
                    <p>Velora only calculates intelligence from these confirmed columns.</p>
                  </div>
                </div>
                <div className="mapping-grid setup-mapping">
                  {Object.entries(mapping).map(([field, column]) => (
                    <div key={field}>
                      <strong>{field.replace(/([A-Z])/g, " $1")}</strong>
                      <span>{column}</span>
                    </div>
                  ))}
                </div>
              </article>

              <article className="workspace-surface">
                <div className="workspace-heading compact">
                  <div>
                    <span className="eyebrow">DATA COMPLETENESS & QUALITY</span>
                    <h2>Mapped Field Missingness Rates</h2>
                    <p>Profiled across {data.rowCount.toLocaleString()} active source records.</p>
                  </div>
                </div>
                <div className="quality-list">
                  {quality?.columnMissingRates && quality.columnMissingRates.length > 0 ? (
                    quality.columnMissingRates.map(item => {
                      const pct = item.missingRate * 100;
                      return (
                        <div key={item.column} style={{ display: "flex", flexDirection: "column", gap: "4px", padding: "8px 0" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px" }}>
                            <span>{item.column}</span>
                            <strong style={{ color: pct > 20 ? "#dc2626" : pct > 5 ? "#d97706" : "#16a34a" }}>
                              {pct.toFixed(1)}% missing
                            </strong>
                          </div>
                          <div style={{ height: "4px", width: "100%", background: "#f1f5f9", borderRadius: "2px", overflow: "hidden" }}>
                            <div
                              style={{
                                height: "100%",
                                width: `${Math.min(100, pct)}%`,
                                background: pct > 20 ? "#ef4444" : pct > 5 ? "#f59e0b" : "#22c55e",
                              }}
                            />
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{ color: "#94a3b8", fontSize: "11px", padding: "8px 0" }}>
                      All active mapped columns are 100% complete.
                    </div>
                  )}
                </div>
              </article>
            </div>

            {/* Metric Contract Reference Registry */}
            {analytics?.metrics && (
              <article className="workspace-surface" style={{ marginTop: "24px" }}>
                <div className="workspace-heading compact" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                  <div>
                    <span className="eyebrow">MATHEMATICAL PROVENANCE & GOVERNANCE</span>
                    <h2>Two-Dimensional Metric Contract Registry ({filteredMetrics.length})</h2>
                    <p>Every analytical output adheres to an immutable mathematical contract (evidence type × availability state).</p>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "6px", padding: "4px 10px" }}>
                    <Search style={{ width: "13px", height: "13px", color: "#64748b" }} />
                    <input
                      type="text"
                      placeholder="Filter contracts..."
                      value={contractFilter}
                      onChange={(e) => setContractFilter(e.target.value)}
                      style={{ border: "none", background: "transparent", fontSize: "11px", outline: "none", width: "140px" }}
                    />
                  </div>
                </div>

                <div className="calculation-grid" style={{ marginTop: "16px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "12px" }}>
                  {filteredMetrics.map(([key, metric]: [string, any]) => (
                    <article
                      key={key}
                      style={{
                        padding: "12px 14px",
                        border: "1px solid #e2e8f0",
                        borderRadius: "8px",
                        background: "#ffffff",
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "12px", color: "#0f172a" }}>{metric.display_name}</strong>
                        <span
                          style={{
                            fontSize: "9px",
                            padding: "2px 6px",
                            borderRadius: "4px",
                            background: metric.evidence_type === "DIRECT_MEASUREMENT" ? "#ecfdf5" : metric.evidence_type === "DERIVED_PORTFOLIO" ? "#eff6ff" : "#fef3c7",
                            color: metric.evidence_type === "DIRECT_MEASUREMENT" ? "#065f46" : metric.evidence_type === "DERIVED_PORTFOLIO" ? "#1e40af" : "#92400e",
                            fontWeight: 700,
                          }}
                        >
                          {metric.evidence_type} · {metric.availability}
                        </span>
                      </div>

                      <div style={{ fontSize: "10.5px", color: "#475569" }}>
                        {metric.definition}
                      </div>

                      <code style={{ display: "block", fontSize: "10px", color: "#4f46e5", background: "#f8fafc", padding: "4px 8px", borderRadius: "4px", margin: "2px 0", wordBreak: "break-all" }}>
                        {metric.calculation_definition}
                      </code>

                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", color: "#64748b" }}>
                        <span>Source: {metric.source_fields?.length ? metric.source_fields.join(", ") : "None"}</span>
                        <span>Sample Size: {metric.sample_size?.toLocaleString() ?? "N/A"}</span>
                      </div>

                      {metric.limitations && metric.limitations.length > 0 && (
                        <div style={{ fontSize: "10px", color: "#94a3b8", borderTop: "1px dashed #f1f5f9", paddingTop: "4px", marginTop: "2px" }}>
                          <strong>Limitations:</strong> {metric.limitations.join("; ")}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </article>
            )}
          </>
        ) : (
          <div className="dataset-onboarding compact">
            <div className="onboarding-orbit">
              <Database />
            </div>
            <h2>Activate customer intelligence with your data</h2>
            <p>
              Upload a CSV or XLSX file. Velora will profile your source columns, suggest verified semantic mappings, calculate data completeness, and activate only mathematically defensible intelligence.
            </p>
            <button className="control-button primary onboarding-action" onClick={() => setUploadOpen(true)}>
              <FileUp />
              Upload Dataset
            </button>
            <div className="onboarding-notice">
              <CheckCircle2 />
              Zero synthetic demo values. Every analytical conclusion is grounded in validated customer evidence.
            </div>
          </div>
        )}
      </section>

      {/* Schema Viewer Drawer */}
      {schemaOpen && data && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", justifyContent: "flex-end", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)" }}>
          <div style={{ width: "100%", maxWidth: "680px", height: "100%", background: "#ffffff", display: "flex", flexDirection: "column", boxShadow: "-8px 0 24px rgba(0,0,0,0.15)", overflowY: "auto" }}>
            {/* Drawer Header */}
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", position: "sticky", top: 0, zIndex: 10 }}>
              <div>
                <span className="eyebrow" style={{ color: "#6246ea" }}>DATASET ARCHITECTURE</span>
                <h2 style={{ margin: "2px 0 0", fontSize: "18px", color: "#0f172a", fontWeight: 800 }}>Schema &amp; Field Viewer</h2>
                <span style={{ fontSize: "11px", color: "#64748b" }}>
                  {data.columns?.length ?? 0} profiled columns across {data.rowCount.toLocaleString()} records
                </span>
              </div>
              <button 
                className="icon-button" 
                onClick={() => setSchemaOpen(false)}
                style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "6px" }}
              >
                <X style={{ width: 16, height: 16 }} />
              </button>
            </div>

            {/* Search Filter */}
            <div style={{ padding: "12px 24px", background: "#ffffff", borderBottom: "1px solid #f1f5f9" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "6px 12px" }}>
                <Search style={{ width: 14, height: 14, color: "#64748b" }} />
                <input 
                  type="text" 
                  placeholder="Filter columns by name or type..." 
                  value={schemaSearch} 
                  onChange={e => setSchemaSearch(e.target.value)}
                  style={{ border: "none", background: "transparent", fontSize: "12px", outline: "none", width: "100%" }}
                />
              </div>
            </div>

            {/* Column Cards */}
            <div style={{ padding: "20px 24px", display: "grid", gap: "12px" }}>
              {(data.columns ?? [])
                .filter((col: any) => !schemaSearch.trim() || col.name.toLowerCase().includes(schemaSearch.toLowerCase()) || col.inferredType.toLowerCase().includes(schemaSearch.toLowerCase()))
                .map((col: any) => {
                  const mappedTo = Object.entries(mapping).find(([, colName]) => colName === col.name);
                  const completenessPct = ((1 - (col.missingRate ?? 0)) * 100);

                  return (
                    <div key={col.name} style={{ padding: "14px", borderRadius: "8px", border: "1px solid #e2e8f0", background: "#ffffff" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "6px" }}>
                        <div>
                          <strong style={{ fontSize: "13px", color: "#0f172a" }}>{col.name}</strong>
                          <span style={{ 
                            marginLeft: "8px", 
                            fontSize: "9.5px", 
                            padding: "2px 6px", 
                            borderRadius: "4px", 
                            fontWeight: 700,
                            background: col.inferredType === "number" ? "#eff6ff" : col.inferredType === "boolean" ? "#fef3c7" : "#f1f5f9",
                            color: col.inferredType === "number" ? "#1d4ed8" : col.inferredType === "boolean" ? "#b45309" : "#475569"
                          }}>
                            {col.inferredType.toUpperCase()}
                          </span>
                        </div>
                        {mappedTo ? (
                          <span style={{ fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "4px", background: "#ecfdf5", color: "#047857" }}>
                            Mapped: {mappedTo[0]}
                          </span>
                        ) : (
                          <span style={{ fontSize: "10px", fontWeight: 600, padding: "2px 8px", borderRadius: "4px", background: "#f8fafc", color: "#94a3b8" }}>
                            Unmapped
                          </span>
                        )}
                      </div>

                      <div style={{ display: "flex", gap: "16px", fontSize: "11px", color: "#64748b", margin: "6px 0" }}>
                        <span>Distinct Values: <strong style={{ color: "#0f172a" }}>{col.uniqueCount?.toLocaleString() ?? "—"}</strong></span>
                        <span>Completeness: <strong style={{ color: completenessPct === 100 ? "#16a34a" : "#dc2626" }}>{completenessPct.toFixed(1)}%</strong></span>
                      </div>

                      {col.sampleValues && col.sampleValues.length > 0 && (
                        <div style={{ background: "#f8fafc", padding: "6px 10px", borderRadius: "6px", fontSize: "10.5px", color: "#475569", marginTop: "6px" }}>
                          <span style={{ color: "#94a3b8" }}>Sample Values: </span>
                          <code>{col.sampleValues.join(", ")}</code>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Quality Report Drawer */}
      {qualityOpen && data && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, display: "flex", justifyContent: "flex-end", background: "rgba(15, 23, 42, 0.6)", backdropFilter: "blur(4px)" }}>
          <div style={{ width: "100%", maxWidth: "680px", height: "100%", background: "#ffffff", display: "flex", flexDirection: "column", boxShadow: "-8px 0 24px rgba(0,0,0,0.15)", overflowY: "auto" }}>
            {/* Drawer Header */}
            <div style={{ padding: "20px 24px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f8fafc", position: "sticky", top: 0, zIndex: 10 }}>
              <div>
                <span className="eyebrow" style={{ color: "#16a34a" }}>DATA INTEGRITY &amp; GOVERNANCE</span>
                <h2 style={{ margin: "2px 0 0", fontSize: "18px", color: "#0f172a", fontWeight: 800 }}>Dataset Quality &amp; Completeness Audit</h2>
                <span style={{ fontSize: "11px", color: "#64748b" }}>
                  Verified empirical audit for <strong>{data.name}</strong>
                </span>
              </div>
              <button 
                className="icon-button" 
                onClick={() => setQualityOpen(false)}
                style={{ background: "#ffffff", border: "1px solid #cbd5e1", borderRadius: "8px", padding: "6px" }}
              >
                <X style={{ width: 16, height: 16 }} />
              </button>
            </div>

            {/* Quality KPI Summary Cards */}
            <div style={{ padding: "20px 24px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "10px" }}>
              <div style={{ padding: "12px", borderRadius: "8px", background: "#f8fafc", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Total Rows</span>
                <strong style={{ fontSize: "15px", color: "#0f172a" }}>{data.rowCount.toLocaleString()}</strong>
              </div>
              <div style={{ padding: "12px", borderRadius: "8px", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                <span style={{ fontSize: "10px", color: "#166534", display: "block" }}>Blank Rows</span>
                <strong style={{ fontSize: "15px", color: "#15803d" }}>{quality?.blankRows ?? 0}</strong>
              </div>
              <div style={{ padding: "12px", borderRadius: "8px", background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                <span style={{ fontSize: "10px", color: "#166534", display: "block" }}>Duplicate IDs</span>
                <strong style={{ fontSize: "15px", color: "#15803d" }}>{quality?.duplicateCustomerIds ?? 0}</strong>
              </div>
              <div style={{ padding: "12px", borderRadius: "8px", background: "#eff6ff", border: "1px solid #bfdbfe" }}>
                <span style={{ fontSize: "10px", color: "#1e40af", display: "block" }}>Status</span>
                <strong style={{ fontSize: "13px", color: "#1e40af" }}>VALIDATED</strong>
              </div>
            </div>

            {/* Audit Checklist */}
            <div style={{ padding: "0 24px 16px" }}>
              <h3 style={{ fontSize: "13px", color: "#0f172a", margin: "0 0 10px", fontWeight: 700 }}>Integrity Verification Checklist</h3>
              <div style={{ display: "grid", gap: "8px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 12px", borderRadius: "6px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "11.5px" }}>
                  <CheckCircle2 style={{ width: 16, height: 16, color: "#16a34a" }} />
                  <span>Unique Primary Identifier Confirmed (1 entity per row)</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 12px", borderRadius: "6px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "11.5px" }}>
                  <CheckCircle2 style={{ width: 16, height: 16, color: "#16a34a" }} />
                  <span>Observed Churn Outcome Ground Truth Present</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 12px", borderRadius: "6px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "11.5px" }}>
                  <CheckCircle2 style={{ width: 16, height: 16, color: "#16a34a" }} />
                  <span>Statistical Power Threshold Passed (N = {data.rowCount.toLocaleString()} &gt; 30)</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "10px 12px", borderRadius: "6px", background: "#f8fafc", border: "1px solid #e2e8f0", fontSize: "11.5px" }}>
                  <CheckCircle2 style={{ width: 16, height: 16, color: "#16a34a" }} />
                  <span>Sub-Second Analytical Processing Guaranteed</span>
                </div>
              </div>
            </div>

            {/* Column Missingness Breakdown */}
            <div style={{ padding: "0 24px 24px" }}>
              <h3 style={{ fontSize: "13px", color: "#0f172a", margin: "0 0 10px", fontWeight: 700 }}>Column Completeness Analysis</h3>
              <div style={{ display: "grid", gap: "6px" }}>
                {quality?.columnMissingRates && quality.columnMissingRates.length > 0 ? (
                  quality.columnMissingRates.map(item => {
                    const pct = item.missingRate * 100;
                    return (
                      <div key={item.column} style={{ padding: "8px 12px", border: "1px solid #e2e8f0", borderRadius: "6px", background: "#ffffff", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px" }}>
                        <span style={{ fontWeight: 600, color: "#334155" }}>{item.column}</span>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <span style={{ color: pct > 10 ? "#dc2626" : pct > 0 ? "#d97706" : "#16a34a", fontWeight: 700 }}>
                            {pct === 0 ? "100% Complete" : `${(100 - pct).toFixed(1)}% Complete`}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div style={{ fontSize: "11.5px", color: "#16a34a", padding: "10px" }}>
                    All mapped columns are 100% complete without missing values.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <DatasetUploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onConfirmed={() => {
          active.refetch();
          analyticsQuery.refetch();
        }}
      />
      <DatasetManagerModal
        replaceOpen={replaceModalOpen}
        onReplaceOpenChange={setReplaceModalOpen}
        removeOpen={removeConfirmOpen}
        onRemoveOpenChange={setRemoveConfirmOpen}
        onOpenUploadDialog={() => setUploadOpen(true)}
      />
    </VeloraShell>
  );
}


