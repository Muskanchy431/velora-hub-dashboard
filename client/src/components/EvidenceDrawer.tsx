import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CheckCircle2, AlertTriangle, ShieldCheck, Database, FileText, Info } from "lucide-react";

export interface EvidenceDrawerData {
  title: string;
  metricId?: string;
  evidenceType: string;
  availability: string;
  sampleSize?: number;
  calculationDefinition?: string;
  sourceFields?: string[];
  populationDefinition?: string;
  baselineComparison?: string;
  statisticalTest?: {
    pValueRaw?: number | null;
    pValueAdjFdr?: number | null;
    isSignificant?: boolean;
    relativeRisk?: number | null;
    oddsRatio?: number | null;
  };
  limitations?: string[];
  gateChecks?: Array<{
    gate_name: string;
    passed: boolean;
    score_or_value: string;
    threshold_required: string;
    explanation: string;
  }>;
}

export function EvidenceDrawer({
  data,
  open,
  onOpenChange,
}: {
  data: EvidenceDrawerData | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!data) return null;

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
              background: "#ede9fe", 
              color: "#6d28d9", 
              textTransform: "uppercase", 
              letterSpacing: "0.05em" 
            }}>
              {data.evidenceType} · {data.availability}
            </span>
            <span style={{ fontSize: "11px", color: "#64748b" }}>Auditable Evidence Record</span>
          </div>
          <DialogTitle style={{ fontSize: "17px", fontWeight: 800, color: "#0f172a" }}>
            {data.title}
          </DialogTitle>
          <DialogDescription style={{ fontSize: "12px", color: "#64748b" }}>
            Complete provenance, statistical validation, and analytical boundaries for this intelligence asset.
          </DialogDescription>
        </DialogHeader>

        <div style={{ display: "grid", gap: "16px", marginTop: "12px", fontSize: "12px" }}>
          {/* Section 1: Definition & Population */}
          <div style={{ background: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
            <strong style={{ color: "#1e293b", display: "block", marginBottom: "6px", fontSize: "12px" }}>
              Calculation Contract
            </strong>
            {data.calculationDefinition && (
              <div style={{ marginBottom: "6px" }}>
                <span style={{ color: "#64748b", fontSize: "11px" }}>Formula: </span>
                <code style={{ fontSize: "11px", color: "#6246ea", background: "#ffffff", padding: "2px 6px", borderRadius: "4px", border: "1px solid #e2e8f0" }}>
                  {data.calculationDefinition}
                </code>
              </div>
            )}
            {data.populationDefinition && (
              <div style={{ marginBottom: "6px", color: "#475569" }}>
                <span style={{ color: "#64748b", fontSize: "11px" }}>Scope: </span>
                {data.populationDefinition}
              </div>
            )}
            {data.sourceFields && data.sourceFields.length > 0 && (
              <div style={{ color: "#475569" }}>
                <span style={{ color: "#64748b", fontSize: "11px" }}>Source Columns: </span>
                <strong>{data.sourceFields.join(", ")}</strong>
              </div>
            )}
            {data.sampleSize !== undefined && (
              <div style={{ marginTop: "4px", color: "#475569" }}>
                <span style={{ color: "#64748b", fontSize: "11px" }}>Sample Size: </span>
                <strong>N = {data.sampleSize.toLocaleString()} accounts</strong>
              </div>
            )}
          </div>

          {/* Section 2: Statistical Validation (if present) */}
          {data.statisticalTest && (
            <div style={{ background: "#f0fdf4", padding: "12px 14px", borderRadius: "8px", border: "1px solid #bbf7d0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                <ShieldCheck style={{ width: 15, height: 15, color: "#16a34a" }} />
                <strong style={{ color: "#166534" }}>Statistical Significance & Multiple Testing Control</strong>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "8px", marginTop: "8px" }}>
                <div style={{ background: "#ffffff", padding: "8px", borderRadius: "6px", border: "1px solid #dcfce7" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>FDR Adjusted p-value (q)</span>
                  <strong style={{ fontSize: "13px", color: data.statisticalTest.isSignificant ? "#16a34a" : "#64748b" }}>
                    {data.statisticalTest.pValueAdjFdr !== null && data.statisticalTest.pValueAdjFdr !== undefined
                      ? data.statisticalTest.pValueAdjFdr.toFixed(4)
                      : "—"}
                  </strong>
                </div>
                <div style={{ background: "#ffffff", padding: "8px", borderRadius: "6px", border: "1px solid #dcfce7" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Relative Risk (RR)</span>
                  <strong style={{ fontSize: "13px", color: (data.statisticalTest.relativeRisk ?? 1) >= 1.15 ? "#dc2626" : "#1e293b" }}>
                    {data.statisticalTest.relativeRisk ? `${data.statisticalTest.relativeRisk.toFixed(2)}x` : "—"}
                  </strong>
                </div>
                <div style={{ background: "#ffffff", padding: "8px", borderRadius: "6px", border: "1px solid #dcfce7" }}>
                  <span style={{ fontSize: "10px", color: "#64748b", display: "block" }}>Test Type</span>
                  <strong style={{ fontSize: "11px", color: "#1e293b" }}>2×2 Chi-Square + BH FDR</strong>
                </div>
              </div>
            </div>
          )}

          {/* Section 3: 9-Point Eligibility Gate Checks (if present) */}
          {data.gateChecks && data.gateChecks.length > 0 && (
            <div>
              <strong style={{ color: "#1e293b", display: "block", marginBottom: "8px", fontSize: "12px" }}>
                9-Point Executive Finding Eligibility Audit
              </strong>
              <div style={{ display: "grid", gap: "6px" }}>
                {data.gateChecks.map((gate, idx) => (
                  <div 
                    key={idx} 
                    style={{ 
                      display: "flex", 
                      alignItems: "flex-start", 
                      gap: "10px", 
                      padding: "8px 10px", 
                      borderRadius: "6px", 
                      background: gate.passed ? "#f8fafc" : "#fff1f2",
                      border: `1px solid ${gate.passed ? "#e2e8f0" : "#fecaca"}`
                    }}
                  >
                    {gate.passed ? (
                      <CheckCircle2 style={{ width: 14, height: 14, color: "#16a34a", marginTop: "2px", flexShrink: 0 }} />
                    ) : (
                      <AlertTriangle style={{ width: 14, height: 14, color: "#dc2626", marginTop: "2px", flexShrink: 0 }} />
                    )}
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span style={{ fontWeight: 700, color: gate.passed ? "#1e293b" : "#991b1b", fontSize: "11px" }}>
                          {gate.gate_name}
                        </span>
                        <span style={{ fontSize: "10px", color: gate.passed ? "#16a34a" : "#dc2626", fontWeight: 700 }}>
                          {gate.score_or_value}
                        </span>
                      </div>
                      <p style={{ margin: "2px 0 0", fontSize: "10.5px", color: "#64748b" }}>
                        {gate.explanation}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 4: Limitations & Boundary Conditions */}
          {data.limitations && data.limitations.length > 0 && (
            <div style={{ background: "#fffbeb", padding: "12px 14px", borderRadius: "8px", border: "1px solid #fef3c7" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                <AlertTriangle style={{ width: 14, height: 14, color: "#d97706" }} />
                <strong style={{ color: "#92400e", fontSize: "11.5px" }}>Analytical Limitations & Boundary Warnings</strong>
              </div>
              <ul style={{ margin: "4px 0 0", paddingLeft: "18px", color: "#78350f", fontSize: "11px", lineHeight: 1.45 }}>
                {data.limitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
