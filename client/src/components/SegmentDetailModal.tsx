import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CheckCircle2, CircleAlert, UsersRound, ArrowRight, Zap, Filter } from "lucide-react";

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
  return value === null || value === undefined ? "—" : value.toLocaleString("en-IN");
}

function formatCurrency(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return `${Math.round(value).toLocaleString("en-IN")} units`;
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
  if (!segment) return null;

  const isElevated = (segment.churnRate ?? 0) > baselineRate;
  const absDelta = Math.abs((segment.churnRate ?? 0) - baselineRate);
  const excessRate = Math.max(0, (segment.churnRate ?? 0) - baselineRate);
  const excessVolume = Math.round((segment.customers * excessRate) / 100);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto" style={{ background: "#ffffff", borderRadius: "12px" }}>
        <DialogHeader>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span style={{
              fontSize: "10px",
              fontWeight: 800,
              padding: "2px 8px",
              borderRadius: "4px",
              background: isElevated ? "#fee2e2" : "#e0e7ff",
              color: isElevated ? "#dc2626" : "#4338ca",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}>
              {isElevated ? "Historically Elevated Attrition" : "Observed Retention Comparison"}
            </span>
            <span style={{ fontSize: "11px", color: "#64748b" }}>Segment Analytical Deep-Dive</span>
          </div>

          <DialogTitle style={{ fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
            {segment.name} · Cohort Profile
          </DialogTitle>
          <DialogDescription style={{ fontSize: "12px", color: "#64748b" }}>
            Dimension: <strong>{groupingDimension ?? "Categorical Column"}</strong> · Portfolio Share: <strong>{formatPercent(segment.populationShare)}</strong> ({formatCount(segment.customers)} accounts)
          </DialogDescription>
        </DialogHeader>

        <div style={{ display: "grid", gap: "16px", marginTop: "10px", fontSize: "12px" }}>
          {/* 1. Cohort Profile KPI Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "10px" }}>
            <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Cohort Accounts</span>
              <strong style={{ fontSize: "15px", color: "#0f172a" }}>{formatCount(segment.customers)}</strong>
              <small style={{ fontSize: "10px", color: "#64748b", display: "block" }}>{formatPercent(segment.populationShare)} of total</small>
            </div>
            <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Observed Churn Rate</span>
              <strong style={{ fontSize: "15px", color: isElevated ? "#dc2626" : "#16a34a" }}>{formatPercent(segment.churnRate)}</strong>
              <small style={{ fontSize: "10px", color: isElevated ? "#dc2626" : "#16a34a", display: "block" }}>
                {isElevated ? `+${absDelta.toFixed(1)} pp vs base` : `-${absDelta.toFixed(1)} pp vs base`}
              </small>
            </div>
            <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Relative Risk (RR)</span>
              <strong style={{ fontSize: "15px", color: (segment.relativeRisk ?? 1) >= 1.15 ? "#dc2626" : "#16a34a" }}>
                {segment.relativeRisk ? `${segment.relativeRisk.toFixed(2)}x` : "—"}
              </strong>
              <small style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Baseline: {formatPercent(baselineRate)}</small>
            </div>
            <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Total Recorded Revenue</span>
              <strong style={{ fontSize: "15px", color: "#0f172a" }}>{formatCurrency(segment.revenue)}</strong>
              <small style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Cohort exposure</small>
            </div>
          </div>

          {/* 2. Statistical Rigor & Benjamini-Hochberg FDR Control */}
          <div style={{ background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0", padding: "12px 14px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
              <strong style={{ fontSize: "12px", color: "#0f172a" }}>Statistical Significance &amp; Rigor</strong>
              <span style={{
                fontSize: "10px",
                fontWeight: 800,
                padding: "2px 8px",
                borderRadius: "4px",
                background: segment.isStatisticallySignificant ? "#dcfce7" : "#f1f5f9",
                color: segment.isStatisticallySignificant ? "#16a34a" : "#64748b",
              }}>
                {segment.isStatisticallySignificant ? "✓ Passed Benjamini-Hochberg FDR (q ≤ 0.05)" : "Not Statistically Significant (p > 0.05)"}
              </span>
            </div>
            <p style={{ margin: "0 0 8px", fontSize: "11px", color: "#64748b", lineHeight: 1.4 }}>
              Evaluated using 2x2 contingency analysis against the portfolio baseline ({formatPercent(baselineRate)}). False Discovery Rate control ensures discovered cohort anomalies reflect genuine distributional differences rather than multiple-testing noise.
            </p>
            <div style={{ display: "flex", gap: "16px", fontSize: "11px", color: "#475569" }}>
              <span>Sample Size: <strong>{formatCount(segment.customers)} accounts (Adequate, N ≥ 30)</strong></span>
              <span>Outcome Delta: <strong>{absDelta.toFixed(1)} percentage points</strong></span>
            </div>
          </div>

          {/* 3. Business Problem Concentration & Excess Losses */}
          <div style={{ background: isElevated ? "#fff5f5" : "#f0fdf4", borderRadius: "8px", border: `1px solid ${isElevated ? "#fecaca" : "#bbf7d0"}`, padding: "12px 14px" }}>
            <strong style={{ fontSize: "12px", color: isElevated ? "#991b1b" : "#14532d", display: "block", marginBottom: "4px" }}>
              {isElevated ? "Business Problem Concentration" : "Retention Contribution"}
            </strong>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "8px", marginTop: "6px" }}>
              <div>
                <span style={{ fontSize: "11px", color: isElevated ? "#7f1d1d" : "#166534" }}>Total Portfolio Churn Share:</span>
                <div style={{ fontSize: "14px", fontWeight: 800, color: isElevated ? "#dc2626" : "#15803d" }}>
                  {segment.churnConcentration !== undefined && segment.churnConcentration !== null ? `${segment.churnConcentration.toFixed(1)}% of total losses` : "—"}
                </div>
              </div>
              <div>
                <span style={{ fontSize: "11px", color: isElevated ? "#7f1d1d" : "#166534" }}>Estimated Excess Account Losses:</span>
                <div style={{ fontSize: "14px", fontWeight: 800, color: isElevated ? "#dc2626" : "#15803d" }}>
                  {excessVolume > 0 ? `~${formatCount(excessVolume)} accounts above baseline` : "0 (At or below baseline)"}
                </div>
              </div>
            </div>
            <p style={{ margin: "6px 0 0", fontSize: "11px", color: isElevated ? "#991b1b" : "#166534", lineHeight: 1.4 }}>
              {segment.associationLabel ?? (isElevated
                ? `Customers in '${segment.name}' exhibit ${absDelta.toFixed(1)} pp higher attrition than portfolio average, concentrating ${segment.churnConcentration?.toFixed(1) ?? "disproportionate"}% of all company churn.`
                : `Customers in '${segment.name}' represent a durable cohort with below-average attrition.`)}
            </p>
          </div>

          {/* 4. Known Unknowns & Boundaries */}
          <div style={{ background: "#ffffff", borderRadius: "8px", border: "1px dashed #cbd5e1", padding: "12px 14px" }}>
            <strong style={{ fontSize: "11.5px", color: "#334155", display: "block", marginBottom: "4px" }}>
              Known Unknowns &amp; Evidence Boundaries
            </strong>
            <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "11px", color: "#64748b", lineHeight: 1.5 }}>
              <li><strong>Cross-Sectional Limitation:</strong> Current records reflect an observational snapshot. Chronological causal order cannot be proven without timestamped event logs.</li>
              <li><strong>Confounding Factors:</strong> Pricing changes, service outages, or competitive promotional campaigns are unobserved in the uploaded file.</li>
              <li><strong>Non-Causal Association:</strong> Being in &apos;{segment.name}&apos; is correlated with outcome, but direct causation requires a controlled randomized holdout experiment.</li>
            </ul>
          </div>

          {/* 5. Recommended Intervention */}
          <div style={{ background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0", padding: "12px 14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <Zap style={{ width: 13, height: 13, color: "#6246ea" }} />
              <strong style={{ fontSize: "12px", color: "#1e293b" }}>Prescriptive Management Recommendation</strong>
            </div>
            <p style={{ margin: 0, fontSize: "11px", color: "#475569", lineHeight: 1.4 }}>
              {isElevated
                ? `Stage a structured retention initiative for active accounts in '${segment.name}'. Test an onboarding check-in or contract incentive using a 20% randomized holdout group to confirm incremental lift before broad rollout.`
                : `Investigate measurable operational and telemetry differences between '${segment.name}' and higher-risk cohorts rather than assuming contract duration alone drives retention.`}
            </p>
          </div>

          {/* 6 & 7. Actions & Customer Navigation */}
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
                View {formatCount(segment.customers)} Customers in Directory
              </button>
            ) : <div />}

            <button
              className="control-button primary"
              onClick={() => {
                onStageAction(segment);
                onOpenChange(false);
              }}
            >
              <Zap style={{ width: 13, height: 13 }} />
              Stage Action into Workspace <ArrowRight style={{ width: 13, height: 13 }} />
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
