import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { trpc } from "@/lib/trpc";
import { clearWorkspaceSnapshot, saveWorkspaceSnapshot } from "@/lib/workspaceCache";
import { toast } from "sonner";
import { useLocation } from "wouter";
import {
  Database,
  FileUp,
  RefreshCw,
  Trash2,
  Sparkles,
  ArrowRight,
  ExternalLink,
  Loader2,
  AlertTriangle,
  UploadCloud,
  CheckCircle2,
} from "lucide-react";

interface DatasetManagerModalProps {
  replaceOpen: boolean;
  onReplaceOpenChange: (open: boolean) => void;
  removeOpen: boolean;
  onRemoveOpenChange: (open: boolean) => void;
  onOpenUploadDialog: () => void;
}

type SampleId = "telco" | "retail" | "bank";

const SAMPLES = [
  {
    id: "telco" as SampleId,
    title: "IBM Telco Customer Churn",
    badge: "Telecommunications",
    scale: "7,043 records, 21 columns",
    desc: "Contract-based risk concentration, fiber optic disparity, tenure inflection points.",
    limitation: "Cross-sectional observation, not prospective forecasting.",
  },
  {
    id: "retail" as SampleId,
    title: "UCI Online Retail II",
    badge: "E-commerce & Retail",
    scale: "1,067,371 records (active sample)",
    desc: "RFM purchasing cycles, revenue concentration, repeat transaction frequency.",
    limitation: "Inactivity-based derived churn, not explicit churn flag.",
  },
  {
    id: "bank" as SampleId,
    title: "UCI Bank Marketing",
    badge: "Banking & Financial Services",
    scale: "41,188 records, 20 variables",
    desc: "Term deposit conversion drivers, contact frequency saturation.",
    limitation: "Target 'y' is subscription (conversion). Duration excluded to prevent leakage.",
  },
];

export function DatasetManagerModal({
  replaceOpen,
  onReplaceOpenChange,
  removeOpen,
  onRemoveOpenChange,
  onOpenUploadDialog,
}: DatasetManagerModalProps) {
  const [, setLocation] = useLocation();
  const [loadingSample, setLoadingSample] = useState<SampleId | null>(null);

  const utils = trpc.useUtils();

  const loadSampleMutation = trpc.dataset.loadSample.useMutation({
    onSuccess: async (result, variables) => {
      await saveWorkspaceSnapshot({
        kind: "sample",
        sampleId: variables.sampleId,
        modelTrained: false,
        updatedAt: Date.now(),
      });
      await Promise.all([
        utils.dataset.active.reset(),
        utils.intelligence.activeAnalytics.reset(),
      ]);
      await utils.invalidate();

      const sampleTitle = SAMPLES.find((s) => s.id === variables.sampleId)?.title || "Sample Dataset";
      toast.success(`${sampleTitle} Activated`, {
        description: `${result.customerCount.toLocaleString()} customer entities derived from ${result.rowCount.toLocaleString()} records. Zero simulated metrics.`,
      });
      setLoadingSample(null);
      onReplaceOpenChange(false);
    },
    onError: (err) => {
      setLoadingSample(null);
      toast.error("Failed to load sample dataset", {
        description: err.message,
      });
    },
  });

  const removeMutation = trpc.dataset.remove.useMutation({
    onSuccess: async () => {
      await clearWorkspaceSnapshot();
      await Promise.all([
        utils.dataset.active.reset(),
        utils.intelligence.activeAnalytics.reset(),
      ]);
      await utils.invalidate();

      toast.success("Active Dataset Removed", {
        description: "All views have been reset. Returned to onboarding experience.",
      });
      onRemoveOpenChange(false);
      setLocation("/");
    },
    onError: (err) => {
      toast.error("Failed to remove active dataset", {
        description: err.message,
      });
    },
  });

  return (
    <>
      {/* REPLACE DATASET MODAL */}
      <Dialog open={replaceOpen} onOpenChange={onReplaceOpenChange}>
        <DialogContent className="dataset-dialog" style={{ maxWidth: "680px" }}>
          <DialogHeader>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
              <div style={{ width: 34, height: 34, borderRadius: "8px", background: "#f3eafe", display: "flex", alignItems: "center", justifyContent: "center", color: "#6246ea" }}>
                <RefreshCw style={{ width: 18, height: 18 }} />
              </div>
              <div>
                <DialogTitle style={{ fontSize: "18px", fontWeight: 800 }}>Replace Active Dataset</DialogTitle>
                <DialogDescription style={{ fontSize: "12px" }}>
                  Upload a new file or switch to another curated sample dataset. Current analysis will be replaced.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Warning Banner */}
          <div style={{ display: "flex", alignItems: "center", gap: "8px", background: "#fffbeb", border: "1px solid #fef3c7", padding: "10px 14px", borderRadius: "8px", fontSize: "12px", color: "#92400e", marginBottom: "16px" }}>
            <AlertTriangle style={{ width: 16, height: 16, flexShrink: 0 }} />
            <span>
              <strong>Warning:</strong> Switching your dataset will update the active canonical data layer. Any unsaved custom annotations or staged actions will be cleared.
            </span>
          </div>

          {/* Option A: Upload New File */}
          <div style={{ marginBottom: "20px" }}>
            <div style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#64748b", letterSpacing: "0.05em", marginBottom: "8px" }}>
              Option 1: Upload Custom Customer Dataset
            </div>
            <div
              onClick={() => {
                onReplaceOpenChange(false);
                onOpenUploadDialog();
              }}
              style={{
                border: "2px dashed #cbd5e1",
                borderRadius: "10px",
                padding: "20px",
                textAlign: "center",
                cursor: "pointer",
                background: "#f8fafc",
                transition: "all 0.15s ease",
              }}
            >
              <UploadCloud style={{ width: 28, height: 28, color: "#6246ea", margin: "0 auto 6px" }} />
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#1e293b" }}>
                Upload CSV, XLSX, XLS, TSV, or JSON
              </div>
              <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                Click to open file picker and semantic mapping flow
              </div>
            </div>
          </div>

          {/* Option B: Choose Curated Sample */}
          <div>
            <div style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#64748b", letterSpacing: "0.05em", marginBottom: "8px" }}>
              Option 2: Switch to Curated Sample Dataset
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {SAMPLES.map((s) => (
                <div
                  key={s.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: "10px",
                    padding: "12px 16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                    background: "#ffffff",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "2px" }}>
                      <strong style={{ fontSize: "13px", color: "#0f172a" }}>{s.title}</strong>
                      <span style={{ fontSize: "9.5px", padding: "1px 6px", borderRadius: "4px", background: "#f1f5f9", color: "#475569", fontWeight: 700 }}>
                        {s.badge}
                      </span>
                    </div>
                    <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                      {s.scale} · {s.desc}
                    </div>
                  </div>
                  <button
                    className="control-button primary"
                    style={{ fontSize: "11px", padding: "6px 12px", flexShrink: 0 }}
                    onClick={() => {
                      setLoadingSample(s.id);
                      loadSampleMutation.mutate({ sampleId: s.id });
                    }}
                    disabled={Boolean(loadingSample)}
                  >
                    {loadingSample === s.id ? (
                      <>
                        <Loader2 className="animate-spin" style={{ width: 12, height: 12, marginRight: 4 }} />
                        Loading...
                      </>
                    ) : (
                      <>
                        Use Sample <ArrowRight style={{ width: 12, height: 12, marginLeft: 4 }} />
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* REMOVE DATASET CONFIRMATION ALERT DIALOG */}
      <AlertDialog open={removeOpen} onOpenChange={onRemoveOpenChange}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
              <div style={{ width: 34, height: 34, borderRadius: "8px", background: "#fee2e2", display: "flex", alignItems: "center", justifyContent: "center", color: "#dc2626" }}>
                <Trash2 style={{ width: 18, height: 18 }} />
              </div>
              <AlertDialogTitle style={{ fontSize: "18px", fontWeight: 800 }}>
                Remove Active Dataset?
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription style={{ fontSize: "13px", color: "#475569", lineHeight: 1.5 }}>
              All current metrics, customer entities, and staged actions will be reset. The platform will return to the First-Time User Experience onboarding screen without any active dataset. Refreshing will not restore previous data.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter style={{ marginTop: "16px" }}>
            <AlertDialogCancel disabled={removeMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                removeMutation.mutate();
              }}
              disabled={removeMutation.isPending}
              style={{ background: "#dc2626", color: "#ffffff", border: "none" }}
            >
              {removeMutation.isPending ? (
                <>
                  <Loader2 className="animate-spin" style={{ width: 14, height: 14, marginRight: 6 }} />
                  Removing...
                </>
              ) : (
                "Confirm & Remove Dataset"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
