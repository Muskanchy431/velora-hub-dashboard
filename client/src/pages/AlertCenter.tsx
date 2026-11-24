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
    <VeloraShell title="Surveillance Alert Center" subtitle="Operational Anomaly Detection & Incident Management">
      <section className="workspace" aria-label="Operational alert surveillance center">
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
                SURVEILLANCE ACTIVE
              </span>
              <strong style={{ fontSize: "13px", color: "#92400e" }}>
                Historical Dataset-Derived Surveillance Alerts
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: "11.5px", color: "#78350f" }}>
              Alerts are deterministically evaluated against verified portfolio baselines. No synthetic real-time alarms are fabricated.
            </p>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button className="control-button" onClick={() => alertsQuery.refetch()}>
              <RefreshCw style={{ width: 12, height: 12 }} /> Refresh Scan
            </button>
          </div>
        </div>

        {/* Metrics Grid */}
        <section className="workspace-metrics-grid">
          <article className="workspace-metric">
            <span className="workspace-metric-orbit coral" />
            <div>
              <span className="workspace-metric-label">Active Critical Alerts</span>
              <strong>{criticalCount}</strong>
              <small>Immediate action required</small>
            </div>
          </article>

          <article className="workspace-metric">
            <span className="workspace-metric-orbit amber" />
            <div>
              <span className="workspace-metric-label">Open / Unacknowledged</span>
              <strong>{openCount}</strong>
              <small>Pending triage</small>
            </div>
          </article>

          <article className="workspace-metric">
            <span className="workspace-metric-orbit violet" />
            <div>
              <span className="workspace-metric-label">Total Surveillance Findings</span>
              <strong>{alerts.length}</strong>
              <small>Evaluated against dataset</small>
            </div>
          </article>

          <article className="workspace-metric">
            <span className="workspace-metric-orbit mint" />
            <div>
              <span className="workspace-metric-label">Actioned into Workspace</span>
              <strong>{actionedCount}</strong>
              <small>Interventions staged</small>
            </div>
          </article>
        </section>

        {/* Alert Filter Toolbar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", flexWrap: "wrap", margin: "16px 0" }}>
          <div style={{ display: "inline-flex", background: "#f1f5f9", padding: "3px", borderRadius: "8px" }}>
            {["ALL", "OPEN", "ACKNOWLEDGED", "INVESTIGATING", "ACTIONED", "RESOLVED"].map(st => (
              <button
                key={st}
                className={`control-button ${filter === st ? "primary" : ""}`}
                style={{ fontSize: "11px", padding: "4px 10px", height: "auto" }}
                onClick={() => setFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ fontSize: "11px", color: "#64748b" }}>Severity:</span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              style={{ padding: "4px 8px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "11.5px", background: "#ffffff" }}
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical Only</option>
              <option value="HIGH">High Only</option>
              <option value="MEDIUM">Medium Only</option>
            </select>
          </div>
        </div>

        {/* Alert List */}
        {alertsQuery.isLoading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
            Scanning active dataset for statistical surveillance anomalies...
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
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                        <span style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background: isCrit ? "#fee2e2" : isHigh ? "#ffedd5" : "#e0f2fe",
                          color: isCrit ? "#dc2626" : isHigh ? "#c2410c" : "#0369a1",
                        }}>
                          {alert.severity} SEVERITY
                        </span>
                        <span style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background: alert.status === "ACTIONED" ? "#dcfce7" : alert.status === "RESOLVED" ? "#f1f5f9" : "#fef3c7",
                          color: alert.status === "ACTIONED" ? "#15803d" : alert.status === "RESOLVED" ? "#475569" : "#92400e",
                        }}>
                          STATUS: {alert.status}
                        </span>
                        <span style={{
                          fontSize: "9.5px",
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: "4px",
                          background: "#f1f5f9",
                          color: "#475569",
                          border: "1px solid #cbd5e1",
                        }}>
                          HISTORICAL DATA-DERIVED ALERT
                        </span>
                        <span style={{ fontSize: "11px", color: "#64748b" }}>
                          Cohort: <strong>{alert.cohort}</strong>
                        </span>
                      </div>

                      <h3 style={{ margin: "0 0 6px", fontSize: "15px", fontWeight: 800, color: "#0f172a" }}>
                        {alert.headline}
                      </h3>

                      <p style={{ margin: "0 0 10px", fontSize: "12px", color: "#334155", lineHeight: 1.45 }}>
                        <strong>Trigger Condition: </strong>{alert.trigger}
                      </p>

                      <div style={{ display: "flex", gap: "16px", fontSize: "11px", color: "#475569", flexWrap: "wrap", marginBottom: "10px" }}>
                        <span>Affected Population: <strong>{formatCount(alert.affectedCustomerCount)} of {formatCount(alert.population)} accounts</strong></span>
                        <span>Observed Delta: <strong style={{ color: "#dc2626" }}>{alert.difference}</strong></span>
                        <span>Baseline: <strong>{alert.baseline}</strong></span>
                        <span>Owner: <strong>{alert.owner}</strong></span>
                      </div>

                      <div style={{ background: "#f8fafc", padding: "10px 12px", borderRadius: "6px", border: "1px solid #e2e8f0", fontSize: "11.5px", color: "#475569" }}>
                        <strong>Recommended Operational Response: </strong>{alert.recommendedResponse}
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
                          <Zap style={{ width: 12, height: 12 }} /> Stage Intervention
                        </button>
                      )}

                      <div style={{ display: "flex", gap: "6px" }}>
                        {alert.status === "OPEN" && (
                          <button
                            className="control-button"
                            style={{ fontSize: "10.5px", padding: "4px 8px", flex: 1, justifyContent: "center" }}
                            onClick={() => updateStatusMutation.mutate({ alertId: alert.alertId, status: "ACKNOWLEDGED" })}
                          >
                            Acknowledge
                          </button>
                        )}
                        {(alert.status === "OPEN" || alert.status === "ACKNOWLEDGED") && (
                          <button
                            className="control-button"
                            style={{ fontSize: "10.5px", padding: "4px 8px", flex: 1, justifyContent: "center" }}
                            onClick={() => updateStatusMutation.mutate({ alertId: alert.alertId, status: "INVESTIGATING" })}
                          >
                            Investigate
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
            No alerts match the selected status filter.
          </div>
        )}
      </section>
    </VeloraShell>
  );
}
