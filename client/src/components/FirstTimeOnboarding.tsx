import { useState, useRef, DragEvent, ChangeEvent } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import {
  UploadCloud,
  FileSpreadsheet,
  Database,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  ExternalLink,
  Layers,
  Activity,
  Info,
  Loader2,
  FileUp,
} from "lucide-react";

interface FirstTimeOnboardingProps {
  onOpenUploadDialog: (file?: File) => void;
}

type SampleId = "telco" | "retail" | "bank";

const SAMPLE_DATASET_CARDS = [
  {
    id: "telco" as SampleId,
    title: "IBM Telco Customer Churn",
    badge: "Telecommunications",
    badgeColor: "#3b82f6",
    badgeBg: "#eff6ff",
    scale: "7,043 records, 21 columns",
    discoveries: [
      "Contract-based risk concentration (Month-to-month vs. Annual).",
      "Fiber optic churn disparity (41.9% vs. 19.0% DSL).",
      "Tenure-based inflection point (first 12 months vs. mature).",
      "Electronic check payment method risk (33.6% churn).",
    ],
    limitation:
      "Observed churn label exists, but no future prediction observation window. Predictive modeling reflects cross-sectional association, not prospective churn forecasting.",
    source: "IBM Community / Kaggle Public Dataset",
    sourceUrl: "https://github.com/IBM/telco-customer-churn-on-icp4d",
  },
  {
    id: "retail" as SampleId,
    title: "UCI Online Retail II",
    badge: "E-commerce & Retail",
    badgeColor: "#10b981",
    badgeBg: "#ecfdf5",
    scale: "1,067,371 records (sample of active customers profiled)",
    discoveries: [
      "Customer purchase recency and frequency distribution.",
      "Revenue concentration (Pareto principle: top 20% generate ~80% of revenue).",
      "Repeat purchase cycles and inter-purchase intervals.",
      "Cross-border customer lifetime value variation (UK vs. international).",
    ],
    limitation:
      "Transaction-level dataset. Churn must be defined by inactivity window (e.g., 90 days without purchase) rather than an explicit binary churn column. Velora derives customer-level metrics through aggregation.",
    source: "UCI Machine Learning Repository",
    sourceUrl: "https://archive.ics.uci.edu/dataset/502/online+retail",
    directDownload: "https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip",
  },
  {
    id: "bank" as SampleId,
    title: "UCI Bank Marketing",
    subTitle: "bank-additional-full.csv",
    badge: "Banking & Financial Services",
    badgeColor: "#8b5cf6",
    badgeBg: "#f5f3ff",
    scale: "41,188 records, 20 input variables, 1 outcome variable",
    discoveries: [
      "Term deposit subscription conversion drivers.",
      "Economic indicator impact (euribor3m, consumer confidence, employment rate).",
      "Campaign contact frequency saturation (diminishing returns after 3+ contacts).",
      "Previous campaign outcome predictive power (poutcome='success' conversion rate).",
    ],
    limitation:
      "The target variable 'y' represents term deposit subscription (conversion), not churn. When using this dataset, Velora operates in conversion intelligence mode. The 'duration' column is excluded from predictive modeling to prevent target leakage, as noted in the original research.",
    source: "UCI Machine Learning Repository / Moro et al., 2014",
    sourceUrl: "https://archive.ics.uci.edu/dataset/222/bank+marketing",
  },
];

const LOADING_STEPS = [
  "Downloading dataset & verifying integrity...",
  "Parsing schema, data types & column profile...",
  "Evaluating data quality & analytical readiness...",
  "Deriving customer entities & computing decision brief...",
];

export function FirstTimeOnboarding({ onOpenUploadDialog }: FirstTimeOnboardingProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [loadingSample, setLoadingSample] = useState<SampleId | null>(null);
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const utils = trpc.useUtils();

  const loadSampleMutation = trpc.dataset.loadSample.useMutation({
    onSuccess: async (result, variables) => {
      await utils.invalidate();

      const sampleTitle = SAMPLE_DATASET_CARDS.find((s) => s.id === variables.sampleId)?.title || "Sample Dataset";
      toast.success(`${sampleTitle} Activated`, {
        description: `${result.customerCount.toLocaleString()} customer entities derived from ${result.rowCount.toLocaleString()} records. Zero simulated metrics.`,
      });
      setLoadingSample(null);
    },
    onError: (err) => {
      setLoadingSample(null);
      toast.error("Failed to load sample dataset", {
        description: err.message || "An unexpected error occurred while processing the sample.",
      });
    },
  });

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      onOpenUploadDialog(files[0]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onOpenUploadDialog(files[0]);
    }
  };

  const handleLoadSample = (sampleId: SampleId) => {
    if (loadingSample) return;
    setLoadingSample(sampleId);
    setLoadingStepIdx(0);

    const stepInterval = setInterval(() => {
      setLoadingStepIdx((prev) => {
        if (prev < LOADING_STEPS.length - 1) return prev + 1;
        clearInterval(stepInterval);
        return prev;
      });
    }, 1200);

    loadSampleMutation.mutate({ sampleId });
  };

  return (
    <div className="first-time-onboarding-container" style={{ maxWidth: "1200px", margin: "0 auto", padding: "10px 0 40px" }}>
      {/* SECTION A — HEADER */}
      <header style={{ textAlign: "center", marginBottom: "36px", maxWidth: "820px", margin: "0 auto 36px" }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "#f5f3ff", border: "1px solid #ddd6fe", padding: "4px 12px", borderRadius: "20px", marginBottom: "14px" }}>
          <Sparkles style={{ width: 14, height: 14, color: "#6246ea" }} />
          <span style={{ fontSize: "11px", fontWeight: 800, color: "#6246ea", letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Precision Customer Intelligence
          </span>
        </div>
        <h1 style={{ fontSize: "34px", fontWeight: 900, color: "#0f172a", letterSpacing: "-0.03em", margin: "0 0 8px", lineHeight: 1.15 }}>
          Welcome to Velora
        </h1>
        <h2 style={{ fontSize: "18px", fontWeight: 600, color: "#475569", margin: "0 0 16px", lineHeight: 1.3 }}>
          Customer Intelligence &amp; Executive Decision Support
        </h2>
        <p style={{ fontSize: "14px", color: "#64748b", lineHeight: 1.6, margin: 0 }}>
          Turn your customer data into actionable business intelligence. Upload your own dataset or explore Velora using one of our recommended sample datasets.
        </p>
      </header>

      {/* SECTION B — PRIMARY ACTION: UPLOAD YOUR DATASET */}
      <section
        style={{
          background: "#ffffff",
          borderRadius: "16px",
          border: isDragging ? "2px dashed #6246ea" : "1px solid #e2e8f0",
          boxShadow: isDragging ? "0 12px 30px rgba(98, 70, 234, 0.12)" : "0 4px 20px rgba(0, 0, 0, 0.04)",
          padding: "32px",
          marginBottom: "44px",
          transition: "all 0.2s ease-in-out",
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "20px" }}>
          <div style={{ width: 36, height: 36, borderRadius: "8px", background: "#f3eafe", display: "flex", alignItems: "center", justifyContent: "center", color: "#6246ea" }}>
            <FileUp style={{ width: 20, height: 20 }} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
              Upload Your Dataset
            </h3>
            <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
              Supported formats: CSV, XLSX, XLS, TSV, JSON (up to 100 MB)
            </p>
          </div>
        </div>

        {/* Dropzone Area */}
        <div
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: "2px dashed #cbd5e1",
            borderRadius: "12px",
            padding: "36px 20px",
            textAlign: "center",
            cursor: "pointer",
            background: isDragging ? "#faf5ff" : "#f8fafc",
            transition: "all 0.15s ease",
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls,.tsv,.txt,.json,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
          <div style={{ width: 52, height: 52, borderRadius: "50%", background: "#ede9fe", color: "#6246ea", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: "12px" }}>
            <UploadCloud style={{ width: 28, height: 28 }} />
          </div>
          <div style={{ fontSize: "15px", fontWeight: 700, color: "#1e293b", marginBottom: "4px" }}>
            Drag and drop your dataset here, or <span style={{ color: "#6246ea", textDecoration: "underline" }}>browse files</span>
          </div>
          <div style={{ fontSize: "12px", color: "#64748b" }}>
            Files are profiled locally and validated through Velora's deterministic evidence engine.
          </div>
          <button
            type="button"
            className="control-button primary"
            style={{ marginTop: "16px", padding: "8px 20px", fontSize: "13px" }}
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
          >
            Select File to Upload
          </button>
        </div>

        {/* Tips Box */}
        <div style={{ marginTop: "18px", display: "flex", alignItems: "flex-start", gap: "10px", background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "8px", padding: "12px 14px" }}>
          <Info style={{ width: 16, height: 16, color: "#16a34a", flexShrink: 0, marginTop: "2px" }} />
          <div style={{ fontSize: "12px", color: "#166534", lineHeight: 1.5 }}>
            <strong>Recommended columns:</strong> Customer ID, Tenure, Monthly Charges, Total Charges, Churn Status. Velora adapts to other column structures automatically through semantic mapping.
          </div>
        </div>
      </section>

      {/* SECTION C — SECONDARY SECTION: EXPLORE WITH SAMPLE DATASETS */}
      <section>
        <div style={{ marginBottom: "22px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <Database style={{ width: 16, height: 16, color: "#6246ea" }} />
            <h3 style={{ margin: 0, fontSize: "20px", fontWeight: 800, color: "#0f172a" }}>
              Explore with Sample Datasets
            </h3>
          </div>
          <p style={{ margin: 0, fontSize: "13px", color: "#64748b" }}>
            Not ready to upload your own data? Choose one of these curated datasets to explore Velora's customer intelligence capabilities.
          </p>
        </div>

        {/* 3 SAMPLE CARDS GRID */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: "20px" }}>
          {SAMPLE_DATASET_CARDS.map((card) => {
            const isLoadingThis = loadingSample === card.id;

            return (
              <article
                key={card.id}
                style={{
                  background: "#ffffff",
                  borderRadius: "14px",
                  border: "1px solid #e2e8f0",
                  boxShadow: "0 2px 12px rgba(0, 0, 0, 0.04)",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  padding: "24px",
                  position: "relative",
                  transition: "transform 0.15s ease, box-shadow 0.15s ease",
                }}
              >
                <div>
                  {/* Card Header & Badge */}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px", gap: "8px" }}>
                    <span
                      style={{
                        fontSize: "10.5px",
                        fontWeight: 800,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        padding: "3px 8px",
                        borderRadius: "6px",
                        background: card.badgeBg,
                        color: card.badgeColor,
                      }}
                    >
                      {card.badge}
                    </span>
                    <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b" }}>
                      {card.scale}
                    </span>
                  </div>

                  <h4 style={{ margin: "0 0 2px", fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
                    {card.title}
                  </h4>
                  {card.subTitle && (
                    <div style={{ fontSize: "11px", fontFamily: "monospace", color: "#64748b", marginBottom: "12px" }}>
                      {card.subTitle}
                    </div>
                  )}

                  {/* What Velora Discovers */}
                  <div style={{ marginTop: "14px", marginBottom: "14px" }}>
                    <div style={{ fontSize: "11px", fontWeight: 800, textTransform: "uppercase", color: "#475569", letterSpacing: "0.04em", marginBottom: "8px" }}>
                      What Velora Discovers:
                    </div>
                    <ul style={{ margin: 0, paddingLeft: "16px", fontSize: "12px", color: "#334155", lineHeight: 1.55 }}>
                      {card.discoveries.map((item, idx) => (
                        <li key={idx} style={{ marginBottom: "4px" }}>
                          {item}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Limitation Note */}
                  <div style={{ background: "#fffbeb", border: "1px solid #fef3c7", borderRadius: "8px", padding: "10px 12px", marginBottom: "14px" }}>
                    <div style={{ fontSize: "10px", fontWeight: 800, color: "#92400e", textTransform: "uppercase", marginBottom: "3px" }}>
                      Analytical Limitation &amp; Governance:
                    </div>
                    <p style={{ margin: 0, fontSize: "11.5px", color: "#78350f", lineHeight: 1.45 }}>
                      {card.limitation}
                    </p>
                  </div>

                  {/* Source Attribution */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "11px", color: "#64748b", marginBottom: "18px", flexWrap: "wrap", gap: "6px" }}>
                    <span>
                      Source: <strong>{card.source}</strong>
                    </span>
                    {card.sourceUrl && (
                      <a
                        href={card.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: "#6246ea", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "3px", fontWeight: 600 }}
                      >
                        Dataset Info <ExternalLink style={{ width: 10, height: 10 }} />
                      </a>
                    )}
                  </div>
                </div>

                {/* Card Action */}
                <div>
                  <button
                    className="control-button primary"
                    style={{
                      width: "100%",
                      justifyContent: "center",
                      padding: "10px 16px",
                      fontSize: "13px",
                      fontWeight: 700,
                    }}
                    onClick={() => handleLoadSample(card.id)}
                    disabled={Boolean(loadingSample)}
                  >
                    {isLoadingThis ? (
                      <>
                        <Loader2 className="animate-spin" style={{ width: 14, height: 14, marginRight: 6 }} />
                        Ingesting Real Data...
                      </>
                    ) : (
                      <>
                        Use This Dataset <ArrowRight style={{ width: 14, height: 14, marginLeft: 6 }} />
                      </>
                    )}
                  </button>

                  {card.directDownload && (
                    <div style={{ textAlign: "center", marginTop: "8px" }}>
                      <a
                        href={card.directDownload}
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: "10.5px", color: "#94a3b8", textDecoration: "underline" }}
                      >
                        Direct official zip download (if needed)
                      </a>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* SAMPLE DATASET LOADING MODAL OVERLAY */}
      {loadingSample && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.75)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "#ffffff",
              borderRadius: "16px",
              padding: "36px 32px",
              maxWidth: "480px",
              width: "100%",
              textAlign: "center",
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
            }}
          >
            <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#f3eafe", color: "#6246ea", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: "16px" }}>
              <Loader2 className="animate-spin" style={{ width: 30, height: 30 }} />
            </div>
            <h3 style={{ margin: "0 0 6px", fontSize: "19px", fontWeight: 800, color: "#0f172a" }}>
              Processing Curated Dataset
            </h3>
            <p style={{ margin: "0 0 20px", fontSize: "13px", color: "#64748b" }}>
              Processing real records through Velora's deterministic profiling, semantic discovery, and quality gates.
            </p>

            {/* Stepper */}
            <div style={{ textAlign: "left", background: "#f8fafc", borderRadius: "10px", padding: "16px", border: "1px solid #e2e8f0" }}>
              {LOADING_STEPS.map((step, idx) => {
                const isDone = idx < loadingStepIdx;
                const isCurrent = idx === loadingStepIdx;
                return (
                  <div
                    key={idx}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      marginBottom: idx === LOADING_STEPS.length - 1 ? 0 : "10px",
                      opacity: isDone || isCurrent ? 1 : 0.45,
                    }}
                  >
                    {isDone ? (
                      <CheckCircle2 style={{ width: 16, height: 16, color: "#16a34a", flexShrink: 0 }} />
                    ) : isCurrent ? (
                      <Loader2 className="animate-spin" style={{ width: 16, height: 16, color: "#6246ea", flexShrink: 0 }} />
                    ) : (
                      <div style={{ width: 16, height: 16, borderRadius: "50%", border: "2px solid #cbd5e1", flexShrink: 0 }} />
                    )}
                    <span style={{ fontSize: "12px", fontWeight: isCurrent ? 700 : 500, color: isCurrent ? "#0f172a" : "#475569" }}>
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
