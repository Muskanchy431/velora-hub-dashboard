import {
  Activity,
  Bell,
  ChartNoAxesCombined,
  ChevronDown,
  CircleUserRound,
  ClipboardList,
  FileText,
  FileUp,
  Gauge,
  Menu,
  PanelLeftClose,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UsersRound,
} from "lucide-react";
import { ReactNode, useState, useMemo, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { clearWorkspaceSnapshot, loadWorkspaceSnapshot } from "@/lib/workspaceCache";
import { DatasetManagerModal } from "./DatasetManagerModal";
import { DatasetUploadDialog } from "./DatasetUploadDialog";

const primaryNav = [
  { label: "Overview", path: "/", icon: Gauge },
  { label: "Customers", path: "/customers", icon: UsersRound },
  { label: "Segments", path: "/segments", icon: CircleUserRound },
  { label: "Investigator", path: "/investigate", icon: ShieldCheck },
  { label: "Actions", path: "/campaigns", icon: ClipboardList },
  { label: "Reports", path: "/reports", icon: FileText },
];

const secondaryNav = [
  { label: "Analytics", path: "/analytics", icon: ChartNoAxesCombined },
  { label: "Predictions", path: "/predictions", icon: Sparkles },
  { label: "Alerts", path: "/alerts", icon: Bell },
  { label: "Journeys", path: "/journeys", icon: Activity },
  { label: "Data & Integrations", path: "/data", icon: SlidersHorizontal },
  { label: "Settings", path: "/settings", icon: Settings },
];

export function VeloraShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const [open, setOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);

  const { user, isAuthenticated } = useAuth();
  const utils = trpc.useUtils();
  const activeDataset = trpc.dataset.active.useQuery(undefined, { enabled: isAuthenticated });
  const loadSampleMutation = trpc.dataset.loadSample.useMutation();
  const confirmUploadMutation = trpc.dataset.confirm.useMutation();
  const trainModelMutation = trpc.model.train.useMutation();
  const rehydratedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || !activeDataset.isFetched || activeDataset.data || rehydratedRef.current) {
      return;
    }
    rehydratedRef.current = true;
    let cancelled = false;

    (async () => {
      const snapshot = await loadWorkspaceSnapshot();
      if (cancelled || !snapshot) return;

      try {
        if (snapshot.kind === "sample") {
          await loadSampleMutation.mutateAsync({ sampleId: snapshot.sampleId });
        } else if (snapshot.kind === "upload") {
          await confirmUploadMutation.mutateAsync({
            fileName: snapshot.fileName,
            contentType: snapshot.contentType,
            payloadBase64: snapshot.payloadBase64,
            payloadEncoding: snapshot.payloadEncoding,
            mapping: snapshot.mapping,
          });
        }
        if (snapshot.modelTrained) {
          await trainModelMutation.mutateAsync();
        }
        if (!cancelled) {
          await utils.invalidate();
        }
      } catch {
        await clearWorkspaceSnapshot();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, activeDataset.isFetched, activeDataset.data]);

  const navigate = (label: string, path: string) => {
    if (!path) {
      toast.message(`${label} will activate when its required dataset fields are available.`, { description: "Upload a dataset from Overview to begin." });
      return;
    }
    setLocation(path);
    setOpen(false);
  };
  const userName = user?.name || "Portfolio Visitor";
  const userInitials = userName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "PV";
  const userRoleLabel = user?.loginMethod === "portfolio-demo" ? "Demo" : user?.role === "admin" ? "Admin" : "Workspace";

  const qualityScore = useMemo(() => {
    const quality = activeDataset.data?.quality as { columnMissingRates?: Array<{ column: string; missingRate: number }> } | null;
    if (!quality?.columnMissingRates || quality.columnMissingRates.length === 0) return 100;
    const avgMissing = quality.columnMissingRates.reduce((acc, c) => acc + c.missingRate, 0) / quality.columnMissingRates.length;
    return Math.max(90, Math.round(100 - avgMissing * 100));
  }, [activeDataset.data?.quality]);

  return (
    <div className="dashboard-shell">
      {open && <button className="mobile-overlay" aria-label="Close navigation" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? "open" : ""}`} aria-label="Primary navigation">
        <div className="brand-lockup" style={{ padding: "16px 14px", display: "flex", alignItems: "center", gap: "10px" }}>
          <img 
            className="brand-mark" 
            src="/velora-mark.svg" 
            alt="Velora" 
            style={{ width: "36px", height: "36px", flexShrink: 0 }} 
          />
          <div>
            <div className="brand-name" style={{ fontSize: "17px", fontWeight: 900, letterSpacing: "0.08em", color: "#ffffff" }}>
              VELORA
            </div>
            <div className="brand-subtitle" style={{ fontSize: "9px", fontWeight: 700, letterSpacing: "0.14em", color: "#94a3b8", textTransform: "uppercase" }}>
              Customer Intelligence
            </div>
          </div>
        </div>
        <div style={{ padding: "0 12px", marginBottom: "4px", fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Executive Workflows
        </div>
        <nav className="side-nav" style={{ marginBottom: "14px" }}>
          {primaryNav.map(({ label, path, icon: Icon }) => (
            <button key={label} className={`nav-item ${location === path || (path === "/campaigns" && location === "/actions") ? "active" : ""}`} onClick={() => navigate(label, path)}>
              <Icon /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div style={{ padding: "0 12px", marginBottom: "4px", fontSize: "10px", fontWeight: 800, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.06em" }}>
          Systems &amp; Governance
        </div>
        <nav className="side-nav">
          {secondaryNav.map(({ label, path, icon: Icon }) => (
            <button key={label} className={`nav-item ${location === path ? "active" : ""}`} onClick={() => navigate(label, path)}>
              <Icon /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="locale-card" style={{ background: "rgba(255, 255, 255, 0.04)", border: "1px solid rgba(255, 255, 255, 0.08)", borderRadius: "8px", padding: "8px 10px", marginBottom: "8px" }}>
            <span className="locale-flag" aria-hidden="true" style={{ color: "#10b981", fontSize: "10px" }}>●</span>
            <div>
              <span className="side-meta" style={{ fontSize: "10.5px", fontWeight: 700, color: "#e2e8f0" }}>Enterprise Edition</span>
              <span className="side-submeta" style={{ fontSize: "9.5px", color: "#94a3b8" }}>Governed Decision Platform</span>
            </div>
          </div>
          <button className="profile-card" onClick={() => navigate("Settings", "/settings")}>
            <span className="avatar">{userInitials}</span>
            <span>
              <span className="side-meta">{userName}</span>
              <span className="side-submeta">{userRoleLabel}</span>
            </span>
            <ChevronDown className="profile-chevron" size={15} />
          </button>
        </div>
      </aside>
      <main className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button menu-toggle" aria-label="Open navigation" onClick={() => setOpen(true)}><Menu /></button>
            <div>
              <h1 className="page-title">{title}</h1>
              <p className="page-subtitle">{subtitle}</p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            {activeDataset.data ? (
              <>
                <div className="workspace-live-status connected" style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 12px" }}>
                  <i className="live-dot" /> 
                  <strong style={{ fontSize: "12px", color: "#0f172a" }}>{activeDataset.data.name}</strong>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>
                    ({activeDataset.data.rowCount.toLocaleString()} records)
                  </span>
                  <span style={{
                    fontSize: "10px",
                    fontWeight: 800,
                    padding: "2px 6px",
                    borderRadius: "4px",
                    background: qualityScore >= 95 ? "#dcfce7" : "#fef3c7",
                    color: qualityScore >= 95 ? "#15803d" : "#92400e"
                  }}>
                    Quality: {qualityScore}%
                  </span>
                </div>
                <button
                  className="control-button"
                  style={{ fontSize: "11px", padding: "5px 10px" }}
                  onClick={() => setReplaceOpen(true)}
                  title="Replace active dataset with another file or sample"
                >
                  <RefreshCw style={{ width: 12, height: 12, marginRight: 4 }} /> Replace Dataset
                </button>
                <button
                  className="control-button"
                  style={{ fontSize: "11px", padding: "5px 10px", color: "#dc2626", borderColor: "#fecaca" }}
                  onClick={() => setRemoveOpen(true)}
                  title="Remove active dataset and return to onboarding"
                >
                  <Trash2 style={{ width: 12, height: 12, marginRight: 4 }} /> Remove Dataset
                </button>
              </>
            ) : (
              <div className="workspace-live-status" style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 12px" }}>
                <i className="live-dot" /> 
                <span style={{ fontSize: "12px", color: "#64748b" }}>No customer dataset connected</span>
                <button
                  className="control-button primary"
                  style={{ fontSize: "11px", padding: "4px 10px", marginLeft: "4px" }}
                  onClick={() => setUploadOpen(true)}
                >
                  <FileUp style={{ width: 11, height: 11, marginRight: 4 }} /> Connect Dataset
                </button>
              </div>
            )}
          </div>
        </header>
        {children}

        {/* Global Dataset Management Dialogs */}
        <DatasetManagerModal
          replaceOpen={replaceOpen}
          onReplaceOpenChange={setReplaceOpen}
          removeOpen={removeOpen}
          onRemoveOpenChange={setRemoveOpen}
          onOpenUploadDialog={() => setUploadOpen(true)}
        />
        <DatasetUploadDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          onConfirmed={() => activeDataset.refetch()}
        />
      </main>
    </div>
  );
}
