import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Info } from "lucide-react";

export interface MetricExplainerProps {
  title: string;
  whatItMeans: string;
  whyItMatters: string;
  howCalculated: string;
  period?: string;
  takeaway?: string;
}

/**
 * Plain-language self-explaining helper for business KPIs, charts, and findings.
 * Supports Progressive Disclosure (Level 1 icon -> Level 2 business explanation).
 */
export function MetricExplainer({
  title,
  whatItMeans,
  whyItMatters,
  howCalculated,
  period = "Active uploaded dataset",
  takeaway,
}: MetricExplainerProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          aria-label={`Explain ${title}`}
          title={`What does ${title} mean?`}
          style={{
            background: "transparent",
            border: "none",
            padding: "2px",
            cursor: "pointer",
            color: "#64748b",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "999px",
            verticalAlign: "middle",
          }}
        >
          <Info style={{ width: 14, height: 14 }} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "320px",
          padding: "14px 16px",
          background: "#ffffff",
          border: "1px solid #cbd5e1",
          borderRadius: "10px",
          boxShadow: "0 10px 25px rgba(15, 23, 42, 0.12)",
          fontSize: "12px",
          color: "#334155",
          lineHeight: 1.5,
          zIndex: 100,
        }}
      >
        <div style={{ fontWeight: 800, color: "#0f172a", fontSize: "13px", marginBottom: "8px", borderBottom: "1px solid #f1f5f9", paddingBottom: "6px" }}>
          {title}
        </div>
        <div style={{ display: "grid", gap: "8px" }}>
          <div>
            <strong style={{ fontSize: "10.5px", color: "#6246ea", textTransform: "uppercase", display: "block" }}>
              What this means
            </strong>
            <span>{whatItMeans}</span>
          </div>
          <div>
            <strong style={{ fontSize: "10.5px", color: "#0f172a", textTransform: "uppercase", display: "block" }}>
              Why it matters
            </strong>
            <span>{whyItMatters}</span>
          </div>
          <div>
            <strong style={{ fontSize: "10.5px", color: "#475569", textTransform: "uppercase", display: "block" }}>
              How it was determined
            </strong>
            <span>{howCalculated}</span>
          </div>
          <div style={{ fontSize: "11px", color: "#64748b", paddingTop: "4px", borderTop: "1px solid #f1f5f9" }}>
            <strong>Coverage:</strong> {period}
          </div>
          {takeaway && (
            <div style={{ background: "#f8fafc", padding: "6px 8px", borderRadius: "6px", fontSize: "11px", color: "#1e293b", borderLeft: "3px solid #6246ea" }}>
              <strong>Key takeaway:</strong> {takeaway}
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
