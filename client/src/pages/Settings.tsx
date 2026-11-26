import { DatasetUploadDialog } from "@/components/DatasetUploadDialog";
import { VeloraShell } from "@/components/VeloraShell";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { CheckCircle2, Database, FileUp, RefreshCw, Server, Settings as SettingsIcon, Sliders, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function Settings() {
  const { user, isAuthenticated } = useAuth();
  const [uploadOpen, setUploadOpen] = useState(false);
  const activeDatasetQuery = trpc.dataset.active.useQuery(undefined, { enabled: isAuthenticated });
  const dataset = activeDatasetQuery.data;

  return (
    <VeloraShell title="Settings" subtitle="Workspace environment, active dataset configuration, and analytical parameters">
      <section className="workspace workspace-page">
        <section className="workspace-metrics-grid">
          <article className="workspace-metric">
            <span className="workspace-metric-orbit violet" />
            <div>
              <span className="workspace-metric-label">Workspace Session</span>
              <strong>{user?.name || "Portfolio Visitor"}</strong>
              <small>{user?.email || "Isolated browser workspace"}</small>
            </div>
          </article>
          <article className="workspace-metric">
            <span className="workspace-metric-orbit mint" />
            <div>
              <span className="workspace-metric-label">Active Dataset</span>
              <strong>{dataset ? dataset.name : "None connected"}</strong>
              <small>{dataset ? `${dataset.rowCount.toLocaleString()} records` : "Upload a dataset"}</small>
            </div>
          </article>
          <article className="workspace-metric">
            <span className="workspace-metric-orbit amber" />
            <div>
              <span className="workspace-metric-label">Upload Capacity</span>
              <strong>4.5 MB / 100k rows</strong>
              <small>Gzip-compressed serverless limit</small>
            </div>
          </article>
          <article className="workspace-metric">
            <span className="workspace-metric-orbit coral" />
            <div>
              <span className="workspace-metric-label">Storage Engine</span>
              <strong>Browser + Serverless</strong>
              <small>Isolated IndexedDB + API compute</small>
            </div>
          </article>
        </section>

        <div className="two-panel-grid">
          <article className="workspace-surface">
            <div className="workspace-heading">
              <div>
                <span className="eyebrow">DATASET CONFIGURATION</span>
                <h2>Active Dataset Details</h2>
                <p>Manage the currently confirmed dataset powering the intelligence platform.</p>
              </div>
              <button className="control-button primary" onClick={() => setUploadOpen(true)}>
                <FileUp />{dataset ? "Replace Dataset" : "Upload Dataset"}
              </button>
            </div>

            {dataset ? (
              <div className="module-status-list">
                <div>
                  <Database />
                  <span>
                    <strong>File Name & Status</strong>
                    <small>{dataset.name} · Confirmed and active</small>
                  </span>
                  <b>{dataset.rowCount.toLocaleString()} rows</b>
                </div>
                <div>
                  <Server />
                  <span>
                    <strong>Active Since</strong>
                    <small>{dataset.activeAt ? new Date(dataset.activeAt).toLocaleString() : "Just now"}</small>
                  </span>
                  <b className="state-healthy">Active</b>
                </div>
                <div>
                  <Sliders />
                  <span>
                    <strong>Mapped Column Attributes</strong>
                    <small>{Object.keys(dataset.mapping || {}).join(", ") || "Automatic mappings"}</small>
                  </span>
                  <b>{Object.keys(dataset.mapping || {}).length} fields</b>
                </div>
              </div>
            ) : (
              <div className="analysis-unavailable">
                <Database />
                <div>
                  <strong>No Active Dataset</strong>
                  <span>Upload a CSV, XLSX, TSV, or JSON dataset to populate the workspace.</span>
                </div>
              </div>
            )}
          </article>

          <article className="workspace-surface">
            <div className="workspace-heading">
              <div>
                <span className="eyebrow">PLATFORM PREFERENCES</span>
                <h2>Analytical Parameters</h2>
                <p>Global thresholds applied to customer risk, segmentation, and currency calculations.</p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '0.5rem 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem', background: '#fafbfe', borderRadius: '8px' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: '0.9rem', color: '#0d133a' }}>Currency Format</strong>
                  <small style={{ color: '#5b657e' }}>Default display format for revenue figures</small>
                </div>
                <span style={{ fontWeight: 600, color: '#3858df' }}>USD ($)</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem', background: '#fafbfe', borderRadius: '8px' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: '0.9rem', color: '#0d133a' }}>High Risk Threshold</strong>
                  <small style={{ color: '#5b657e' }}>Threshold for elevated risk flags</small>
                </div>
                <span style={{ fontWeight: 600, color: '#e53935' }}>≥ 70 / 100</span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem', background: '#fafbfe', borderRadius: '8px' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: '0.9rem', color: '#0d133a' }}>Active Window</strong>
                  <small style={{ color: '#5b657e' }}>Recency window for active customer calculation</small>
                </div>
                <span style={{ fontWeight: 600, color: '#2e7d32' }}>30 Days</span>
              </div>
            </div>
          </article>
        </div>

        <DatasetUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} onConfirmed={() => activeDatasetQuery.refetch()} />
      </section>
    </VeloraShell>
  );
}
