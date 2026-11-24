import {
  Activity,
  Bell,
  ChartNoAxesCombined,
  ChevronDown,
  CircleUserRound,
  ClipboardList,
  FileText,
  Gauge,
  Menu,
  PanelLeftClose,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { ReactNode, useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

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
  const { user, isAuthenticated } = useAuth();
  const activeDataset = trpc.dataset.active.useQuery(undefined, { enabled: isAuthenticated });
  const navigate = (label: string, path: string) => {
    if (!path) {
      toast.message(`${label} will activate when its required dataset fields are available.`, { description: "Upload a dataset from Overview to begin." });
      return;
    }
    setLocation(path);
    setOpen(false);
  };
  const userName = user?.name || "Enterprise Administrator";
  const userInitials = userName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase() || "EA";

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
          <button className="profile-card" onClick={() => toast.message(userName, { description: "Administrator profile menu." })}>
            <span className="avatar">{userInitials}</span>
            <span>
              <span className="side-meta">{userName}</span>
              <span className="side-submeta">Admin</span>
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
          <div className={`workspace-live-status ${activeDataset.data ? "connected" : ""}`}>
            <i className="live-dot" /> 
            {activeDataset.data ? `Active dataset: ${activeDataset.data.name}` : "No customer dataset connected"}
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
