import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ArrowRight, Zap, Filter, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";

export interface SegmentDetailModalProps {
  segment: any | null;
  baselineRate: number;
  groupingDimension?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStageAction: (segment: any) => void;
  onFilterCustomers?: (segmentName: string) => void;
}

function formatCount(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : value.toLocaleString("en-US");
}

function formatCurrency(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  return `$${value.toFixed(2)}`;
}

function formatPercent(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : `${value.toFixed(1)}%`;
}

export function SegmentDetailModal({
  segment,
  baselineRate,
  groupingDimension,
  open,
  onOpenChange,
  onStageAction,
  onFilterCustomers,
}: SegmentDetailModalProps) {
  const [showTech, setShowTech] = useState(false);

  if (!segment) return null;

  const hasChurn = segment.churnRate !== null && segment.churnRate !== undefined;
  const isElevated = hasChurn && (segment.churnRate ?? 0) > baselineRate;
  const absDelta = hasChurn ? Math.abs((segment.churnRate ?? 0) - baselineRate) : 0;
  const excessRate = hasChurn ? Math.max(0, (segment.churnRate ?? 0) - baselineRate) : 0;
  const excessVolume = hasChurn ? Math.round((segment.customers * excessRate) / 100) : 0;
  const avgPerCustomer = segment.customers && segment.revenue ? segment.revenue / segment.customers : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto" style={{ background: "#ffffff", borderRadius: "12px" }}>
        <DialogHeader>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span
              style={{
                fontSize: "10px",
                fontWeight: 800,
                padding: "2px 8px",
                borderRadius: "4px",
                background: hasChurn ? (isElevated ? "#fee2e2" : "#e0e7ff") : "#e0f2fe",
                color: hasChurn ? (isElevated ? "#dc2626" : "#4338ca") : "#0369a1",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              {hasChurn ? (isElevated ? "Needs Attention" : "Strong Retention") : "Customer Group"}
            </span>
            <span style={{ fontSize: "11px", color: "#64748b" }}>Group Summary</span>
          </div>

          <DialogTitle style={{ fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
            {segment.name}
          </DialogTitle>
          <DialogDescription style={{ fontSize: "12px", color: "#64748b" }}>
            Customers grouped by <strong>{groupingDimension ?? "Category"}</strong> ·{" "}
            <strong>{formatCount(segment.customers)}</strong> customers ({formatPercent(segment.populationShare)} of your total base)
          </DialogDescription>
        </DialogHeader>

        <div style={{ display: "grid", gap: "14px", marginTop: "8px", fontSize: "12px" }}>
          {/* Level 1 Key Numbers */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "10px" }}>
            <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Customers in Group</span>
              <strong style={{ fontSize: "15px", color: "#0f172a" }}>{formatCount(segment.customers)}</strong>
              <small style={{ fontSize: "10px", color: "#64748b", display: "block" }}>{formatPercent(segment.populationShare)} of all customers</small>
            </div>
            {hasChurn ? (
              <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Share Who Left</span>
                <strong style={{ fontSize: "15px", color: isElevated ? "#dc2626" : "#16a34a" }}>{formatPercent(segment.churnRate)}</strong>
                <small style={{ fontSize: "10px", color: isElevated ? "#dc2626" : "#16a34a", display: "block" }}>
                  {isElevated ? `${absDelta.toFixed(1)}% above average` : `${absDelta.toFixed(1)}% below average`}
                </small>
              </div>
            ) : (
              <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Avg. Customer Spend</span>
                <strong style={{ fontSize: "15px", color: "#0f172a" }}>{formatCurrency(avgPerCustomer)}</strong>
                <small style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Per customer in group</small>
              </div>
            )}
            <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Total Recorded Revenue</span>
              <strong style={{ fontSize: "15px", color: "#0f172a" }}>{formatCurrency(segment.revenue)}</strong>
              <small style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Combined spend</small>
            </div>
          </div>

          {/* What Makes This Group Different & Why It Matters */}
          <div
            style={{
              background: hasChurn ? (isElevated ? "#fff5f5" : "#f0fdf4") : "#f8fafc",
              borderRadius: "8px",
              border: `1px solid ${hasChurn ? (isElevated ? "#fecaca" : "#bbf7d0") : "#e2e8f0"}`,
              padding: "12px 14px",
            }}
          >
            <strong style={{ fontSize: "12px", color: hasChurn ? (isElevated ? "#991b1b" : "#14532d") : "#0f172a", display: "block", marginBottom: "4px" }}>
              What makes this group stand out
            </strong>
            <p style={{ margin: 0, fontSize: "11.5px", color: hasChurn ? (isElevated ? "#7f1d1d" : "#166534") : "#334155", lineHeight: 1.5 }}>
              {hasChurn
                ? isElevated
                  ? `Customers in '${segment.name}' leave ${absDelta.toFixed(1)}% more often than your overall average (${formatPercent(baselineRate)}). This group accounts for ${segment.churnConcentration?.toFixed(1) ?? "a large share"}% of all lost customers${excessVolume > 0 ? ` (about ${formatCount(excessVolume)} extra lost customers compared to average)` : ""}.`
                  : `Customers in '${segment.name}' stay significantly longer than your overall average (${formatPercent(baselineRate)}). Studying what works well for this group can help improve retention elsewhere.`
                : `The '${segment.name}' group holds ${formatCount(segment.customers)} customers generating ${formatCurrency(segment.revenue)} in recorded revenue.`}
            </p>
          </div>

          {/* Suggested Next Step */}
          <div style={{ background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0", padding: "12px 14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <Zap style={{ width: 13, height: 13, color: "#6246ea" }} />
              <strong style={{ fontSize: "12px", color: "#1e293b" }}>What you could do next</strong>
            </div>
            <p style={{ margin: 0, fontSize: "11.5px", color: "#475569", lineHeight: 1.5 }}>
              {hasChurn
                ? isElevated
                  ? `Start a focused outreach or retention plan for active customers in '${segment.name}'. Try reaching out to a sample first and compare results against a holdout group to see if it helps.`
                  : `Look at what keeps customers satisfied in '${segment.name}' and test similar practices with higher-loss customer groups.`
                : `Review top-spending customers in '${segment.name}' and plan targeted engagement or loyalty offers.`}
            </p>
          </div>

          {/* Level 3: Optional Technical Details */}
          <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "8px" }}>
            <button
              type="button"
              onClick={() => setShowTech(!showTech)}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                fontSize: "11px",
                color: "#6246ea",
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                width: "100%",
              }}
            >
              <span>Technical &amp; Statistical Details (Level 3)</span>
              {showTech ? <ChevronUp style={{ width: 14, height: 14 }} /> : <ChevronDown style={{ width: 14, height: 14 }} />}
            </button>
            {showTech && (
              <div style={{ marginTop: "8px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0", padding: "10px 12px", fontSize: "11px", color: "#475569", display: "grid", gap: "6px" }}>
                {hasChurn && (
                  <>
                    <div>
                      <strong>Statistical Support: </strong>
                      {segment.isStatisticallySignificant
                        ? "Passed 2×2 Chi-Square comparison with Benjamini-Hochberg FDR adjustment (q ≤ 0.05)."
                        : "Difference is not statistically distinguishable from sampling noise (p > 0.05)."}
                    </div>
                    <div>
                      <strong>Relative Risk (vs. baseline): </strong>
                      {segment.relativeRisk ? `${segment.relativeRisk.toFixed(3)}x` : "—"} · <strong>Sample Size: </strong>N = {formatCount(segment.customers)}
                    </div>
                  </>
                )}
                <div>
                  <strong>Limitations: </strong>
                  Observations reflect historical snapshot data and establish group association, not proven direct cause without a controlled test.
                </div>
              </div>
            )}
          </div>

          {/* Navigation & Actions */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px", paddingTop: "8px", borderTop: "1px solid #e2e8f0" }}>
            {onFilterCustomers ? (
              <button
                className="control-button"
                onClick={() => {
                  onFilterCustomers(segment.name);
                  onOpenChange(false);
                }}
              >
                <Filter style={{ width: 13, height: 13 }} />
                View {formatCount(segment.customers)} Customers
              </button>
            ) : (
              <div />
            )}

            <button
              className="control-button primary"
              onClick={() => {
                onStageAction(segment);
                onOpenChange(false);
              }}
            >
              <Zap style={{ width: 13, height: 13 }} />
              Plan Action for Group <ArrowRight style={{ width: 13, height: 13 }} />
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
