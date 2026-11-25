import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Eye,
  Filter,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  UsersRound,
  Zap,
} from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import type { AlertStatus, AlertSeverity } from "../../../server/alertEngine";

function formatCount(val: number | null | undefined): string {
  if (val === null || val === undefined) return "—";
  return val.toLocaleString("en-US");
}

export default function AlertCenter() {
  const { isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const [filter, setFilter] = useState<string>("ALL");
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");

  const utils = trpc.useContext();
  const activeDataset = trpc.dataset.active.useQuery(undefined, { enabled: isAuthenticated });
  const alertsQuery = trpc.alert.list.useQuery(undefined, { enabled: isAuthenticated });
  const alerts = alertsQuery.data ?? [];

  const updateStatusMutation = trpc.alert.updateStatus.useMutation({
    onSuccess: (updated) => {
      utils.alert.list.invalidate();
      toast.success(`Alert Updated: ${updated.status}`, {
        description: `Alert '${updated.headline}' is now marked ${updated.status}.`,
      });
    },
    onError: (err) => {
      toast.error("Failed to update alert", { description: err.message });
    }
  });

  const stageActionMutation = trpc.alert.stageAction.useMutation({
    onSuccess: (res) => {
      utils.alert.list.invalidate();
      utils.action.list.invalidate();
      toast.success(`Intervention Staged from Alert`, {
        description: `Transferred to Action Workspace with READY status.`,
      });
      setLocation(`/campaigns?id=${res.action.id}`);
    },
    onError: (err) => {
      toast.error("Failed to stage action", { description: err.message });
    }
  });

  const filteredAlerts = alerts.filter(a => {
    if (filter !== "ALL" && a.status !== filter) return false;
    if (severityFilter !== "ALL" && a.severity !== severityFilter) return false;
    return true;
  });

  const criticalCount = alerts.filter(a => a.severity === "CRITICAL").length;
  const openCount = alerts.filter(a => a.status === "OPEN").length;
  const actionedCount = alerts.filter(a => a.status === "ACTIONED").length;

  if (!activeDataset.data && !activeDataset.isLoading) {
    return (
      <VeloraShell title="Surveillance Alert Center" subtitle="Operational Anomaly Detection & Incident Management">
        <section className="workspace workspace-page">
          <div className="imported-data-empty">
            <Bell />
            <div>
              <strong>No Active Customer Dataset Found</strong>
              <span>Upload or connect a customer dataset to run surveillance scans and anomaly detection.</span>
              <button className="control-button primary" onClick={() => setLocation("/")} style={{ marginTop: "12px" }}>
                Go to Overview &amp; Connect Dataset
              </button>
            </div>
          </div>
        </section>
      </VeloraShell>
    );
  }

  return (
    <VeloraShell title="Important Changes & Alerts" subtitle="Patterns in your customer data that deserve prompt attention">
      <section className="workspace" aria-label="Customer alerts">
        {/* Surveillance Header Notice */}
        <div style={{
          padding: "16px 20px",
          borderRadius: "10px",
          background: "linear-gradient(135deg, #fffbeb 0%, #ffffff 100%)",
          border: "1px solid #fef3c7",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "16px"
        }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
              <span style={{ fontSize: "10px", fontWeight: 800, padding: "2px 8px", borderRadius: "4px", background: "#f59e0b", color: "#ffffff", textTransform: "uppercase" }}>
                Active Monitoring
              </span>
              <strong style={{ fontSize: "13px", color: "#92400e" }}>
                Notable Patterns Found in Your Data
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: "11.5px", color: "#78350f" }}>
              Alerts highlight meaningful customer loss or risk spikes measured directly in your uploaded file. Small everyday fluctuations are filtered out.
            </p>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button className="control-button" onClick={() => alertsQuery.refetch()}>
              <RefreshCw style={{ width: 12, height: 12 }} /> Check Again
            </button>
          </div>
        </div>

        {/* Metrics Grid */}
        <section className="workspace-metrics-grid">
          <article className="workspace-metric">
            <span className="workspace-metric-orbit coral" />
            <div>
              <span className="workspace-metric-label">Urgent Alerts</span>
              <strong>{criticalCount}</strong>
              <small>High-impact customer issues</small>
            </div>
          </article>

          <article className="workspace-metric">
            <span className="workspace-metric-orbit amber" />
            <div>
              <span className="workspace-metric-label">Needs Review</span>
              <strong>{openCount}</strong>
              <small>Waiting for your review</small>
            </div>
          </article>

          <article className="workspace-metric">
            <span className="workspace-metric-orbit violet" />
            <div>
              <span className="workspace-metric-label">Total Alerts Found</span>
              <strong>{alerts.length}</strong>
              <small>From your active dataset</small>
            </div>
          </article>

          <article className="workspace-metric">
            <span className="workspace-metric-orbit mint" />
            <div>
              <span className="workspace-metric-label">Actions Started</span>
              <strong>{actionedCount}</strong>
              <small>Moved into your Action Plan</small>
            </div>
          </article>
        </section>

        {/* Alert Filter Toolbar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", margin: "16px 0" }}>
          <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "3px", borderRadius: "8px", flexWrap: "wrap" }}>
            {[
              { id: "ALL", label: "All" },
              { id: "OPEN", label: "Needs Review" },
              { id: "ACKNOWLEDGED", label: "Seen" },
              { id: "INVESTIGATING", label: "Looking Into" },
              { id: "ACTIONED", label: "Action Planned" },
              { id: "RESOLVED", label: "Handled" },
            ].map(st => (
              <button
                key={st.id}
                className={`control-button ${filter === st.id ? "primary" : ""}`}
                style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                onClick={() => setFilter(st.id)}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "11px", color: "#64748b" }}>Priority:</span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px", background: "#ffffff" }}
            >
              <option value="ALL">All Priorities</option>
              <option value="CRITICAL">Urgent Only</option>
              <option value="HIGH">High Only</option>
              <option value="MEDIUM">Moderate Only</option>
            </select>
          </div>
        </div>

        {/* Alert List */}
        {alertsQuery.isLoading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            Checking your customer data for important changes...
          </div>
        ) : filteredAlerts.length > 0 ? (
          <div style={{ display: "grid", gap: "14px" }}>
            {filteredAlerts.map(alert => {
              const isCrit = alert.severity === "CRITICAL";
              const isHigh = alert.severity === "HIGH";

              return (
                <article
                  key={alert.alertId}
                  className="workspace-surface"
                  style={{
                    padding: "18px 20px",
                    margin: 0,
                    borderLeft: `4px solid ${isCrit ? "#dc2626" : isHigh ? "#ea580c" : "#3b82f6"}`,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
                    <div style={{ flex: 1, minWidth: "300px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px", flexWrap: "wrap" }}>
                        <span style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background: isCrit ? "#fee2e2" : isHigh ? "#ffedd5" : "#e0f2fe",
                          color: isCrit ? "#dc2626" : isHigh ? "#c2410c" : "#0369a1",
                        }}>
                          {isCrit ? "URGENT" : isHigh ? "HIGH PRIORITY" : "NOTABLE"}
                        </span>
                        <span style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background: alert.status === "ACTIONED" ? "#dcfce7" : alert.status === "RESOLVED" ? "#f1f5f9" : "#fef3c7",
                          color: alert.status === "ACTIONED" ? "#15803d" : alert.status === "RESOLVED" ? "#475569" : "#92400e",
                        }}>
                          {alert.status === "ACTIONED" ? "ACTION PLANNED" : alert.status === "OPEN" ? "NEEDS REVIEW" : alert.status}
                        </span>
                        <span style={{ fontSize: "11px", color: "#64748b" }}>
                          Group: <strong>{alert.cohort}</strong>
                        </span>
                      </div>

                      <h3 style={{ margin: "0 0 6px", fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>
                        {alert.headline}
                      </h3>

                      <p style={{ margin: "0 0 8px", fontSize: "12px", color: "#334155", lineHeight: 1.5 }}>
                        <strong>What happened: </strong>{alert.trigger}
                      </p>

                      <p style={{ margin: "0 0 10px", fontSize: "12px", color: "#475569", lineHeight: 1.5 }}>
                        <strong>Why it matters: </strong>{alert.businessImplication}
                      </p>

                      <div style={{ display: "flex", gap: "16px", fontSize: "11px", color: "#475569", flexWrap: "wrap", marginBottom: "10px" }}>
                        <span>Who is affected: <strong>{formatCount(alert.affectedCustomerCount)} of {formatCount(alert.population)} customers</strong></span>
                        <span>Difference: <strong style={{ color: "#dc2626" }}>{alert.difference}</strong></span>
                        <span>Suggested owner: <strong>{alert.owner}</strong></span>
                      </div>

                      <div style={{ background: "#f8fafc", padding: "10px 12px", borderRadius: "6px", border: "1px solid #e2e8f0", fontSize: "11.5px", color: "#334155" }}>
                        <strong>Recommended next step: </strong>{alert.recommendedResponse}
                      </div>
                    </div>

                    {/* Operational Action Controls */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: "160px" }}>
                      {alert.status !== "ACTIONED" && (
                        <button
                          className="control-button primary"
                          style={{ fontSize: "11px", padding: "6px 12px", justifyContent: "center" }}
                          onClick={() => stageActionMutation.mutate({ alertId: alert.alertId })}
                        >
                          <Zap style={{ width: 12, height: 12 }} /> Plan Action
                        </button>
                      )}

                      <div style={{ display: "flex", gap: "6px" }}>
                        {alert.status === "OPEN" && (
                          <button
                            className="control-button"
                            style={{ fontSize: "10.5px", padding: "4px 8px", flex: 1, justifyContent: "center" }}
                            onClick={() => updateStatusMutation.mutate({ alertId: alert.alertId, status: "ACKNOWLEDGED" })}
                          >
                            Mark Seen
                          </button>
                        )}
                        {(alert.status === "OPEN" || alert.status === "ACKNOWLEDGED") && (
                          <button
                            className="control-button"
                            style={{ fontSize: "10.5px", padding: "4px 8px", flex: 1, justifyContent: "center" }}
                            onClick={() => updateStatusMutation.mutate({ alertId: alert.alertId, status: "INVESTIGATING" })}
                          >
                            Look Into
                          </button>
                        )}
                        {alert.status !== "RESOLVED" && (
                          <button
                            className="control-button"
                            style={{ fontSize: "10.5px", padding: "4px 8px", flex: 1, justifyContent: "center" }}
                            onClick={() => updateStatusMutation.mutate({ alertId: alert.alertId, status: "RESOLVED" })}
                          >
                            Resolve
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            {alerts.length === 0
              ? "No unusual losses or risk spikes were detected in this dataset."
              : "No alerts match the selected filter."}
          </div>
        )}
      </section>
    </VeloraShell>
  );
}
