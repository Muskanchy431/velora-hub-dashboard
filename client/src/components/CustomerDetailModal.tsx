import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { CircleAlert, UsersRound, ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";

export interface CustomerDetailModalProps {
  customer: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStageCohortAction?: (cohort: string) => void;
}

function formatMoney(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  return `$${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function CustomerDetailModal({
  customer,
  open,
  onOpenChange,
  onStageCohortAction,
}: CustomerDetailModalProps) {
  const [showAllFields, setShowAllFields] = useState(false);

  if (!customer) return null;

  const evidence = customer.evidence ?? {};
  const hasChurnFlag = evidence.churn !== undefined && evidence.churn !== null && evidence.churn !== "";
  const isChurned = Boolean(
    evidence.churn === "Yes" ||
    evidence.churn === true ||
    evidence.churn === "true" ||
    evidence.churn === "1" ||
    evidence.churn === 1
  );

  const hasEngagement = Boolean(evidence.monthlyActiveDays || evidence.monthlyUsageUnits || evidence.acquisitionChannel);
  const hasService = Boolean(evidence.supportTickets90d || evidence.escalations90d || evidence.csat);
  const hasMilestones = Boolean(evidence.signupDate || evidence.onboardingDate || evidence.firstValueDate);

  const statusLabel = hasChurnFlag ? (isChurned ? "Customer Left" : "Active Customer") : "Recorded Account";
  const statusBg = hasChurnFlag ? (isChurned ? "#fee2e2" : "#dcfce7") : "#e0f2fe";
  const statusColor = hasChurnFlag ? (isChurned ? "#dc2626" : "#15803d") : "#0369a1";

  const recordedEntries = Object.entries(evidence).filter(([, val]) => val !== undefined && val !== null && val !== "");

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
                background: statusBg,
                color: statusColor,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              {statusLabel}
            </span>
            <span style={{ fontSize: "11px", color: "#64748b" }}>Customer Profile</span>
          </div>

          <DialogTitle style={{ fontSize: "18px", fontWeight: 800, color: "#0f172a" }}>
            {customer.name || customer.externalId}
          </DialogTitle>
          <DialogDescription style={{ fontSize: "12px", color: "#64748b" }}>
            Customer ID: <code style={{ color: "#6246ea" }}>{customer.externalId}</code>
            {customer.segment ? (
              <>
                {" "}
                · Group: <strong>{customer.segment}</strong>
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <div style={{ display: "grid", gap: "14px", marginTop: "8px", fontSize: "12px" }}>
          {/* Level 1 Summary Numbers */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: "10px" }}>
            <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Total Recorded Spend</span>
              <strong style={{ fontSize: "15px", color: "#0f172a" }}>{formatMoney(customer.revenue)}</strong>
            </div>
            {evidence.tenure !== undefined && evidence.tenure !== null && (
              <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Customer Tenure</span>
                <strong style={{ fontSize: "15px", color: "#0f172a" }}>{evidence.tenure} months</strong>
              </div>
            )}
            {evidence.monthlyCharges !== undefined && evidence.monthlyCharges !== null && (
              <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Monthly Spend</span>
                <strong style={{ fontSize: "15px", color: "#0f172a" }}>{formatMoney(evidence.monthlyCharges)} / mo</strong>
              </div>
            )}
            <div style={{ padding: "10px 12px", background: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
              <span style={{ fontSize: "10.5px", color: "#64748b", display: "block" }}>Rows in Dataset</span>
              <strong style={{ fontSize: "15px", color: "#0f172a" }}>{customer.sourceRecordCount ?? 1}</strong>
            </div>
          </div>

          {/* Purchase or Subscription Summary (only showing fields present) */}
          <div style={{ background: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
            <div style={{ padding: "8px 12px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between" }}>
              <strong style={{ fontSize: "11px", color: "#0f172a", textTransform: "uppercase" }}>Customer Summary</strong>
              <span style={{ fontSize: "10px", color: "#16a34a", fontWeight: 700 }}>Direct from your file</span>
            </div>
            <div style={{ padding: "10px 12px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "8px", fontSize: "11.5px" }}>
              <div>
                <span style={{ color: "#64748b" }}>Group:</span> <strong>{customer.segment || "Not grouped"}</strong>
              </div>
              {evidence.contract && (
                <div>
                  <span style={{ color: "#64748b" }}>Plan / Contract:</span> <strong>{String(evidence.contract)}</strong>
                </div>
              )}
              {evidence.paymentMethod && (
                <div>
                  <span style={{ color: "#64748b" }}>Payment Method:</span> <strong>{String(evidence.paymentMethod)}</strong>
                </div>
              )}
              {evidence.internetService && (
                <div>
                  <span style={{ color: "#64748b" }}>Service Type:</span> <strong>{String(evidence.internetService)}</strong>
                </div>
              )}
              {evidence.region && (
                <div>
                  <span style={{ color: "#64748b" }}>Location:</span> <strong>{String(evidence.region)}</strong>
                </div>
              )}
              {customer.primarySignal && (
                <div>
                  <span style={{ color: "#64748b" }}>Key Attribute:</span> <strong>{String(customer.primarySignal)}</strong>
                </div>
              )}
            </div>
          </div>

          {/* Optional Activity & Service Details (only if present in uploaded dataset) */}
          {(hasEngagement || hasService || hasMilestones) && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" }}>
              {hasEngagement && (
                <div style={{ background: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                  <div style={{ padding: "8px 12px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                    <strong style={{ fontSize: "11px", color: "#0f172a", textTransform: "uppercase" }}>Activity</strong>
                  </div>
                  <div style={{ padding: "10px 12px", display: "grid", gap: "6px", fontSize: "11px" }}>
                    {evidence.monthlyActiveDays !== undefined && (
                      <div><span style={{ color: "#64748b" }}>Active Days / Month:</span> <strong>{evidence.monthlyActiveDays}</strong></div>
                    )}
                    {evidence.monthlyUsageUnits !== undefined && (
                      <div><span style={{ color: "#64748b" }}>Usage:</span> <strong>{evidence.monthlyUsageUnits}</strong></div>
                    )}
                    {evidence.acquisitionChannel && (
                      <div><span style={{ color: "#64748b" }}>Channel:</span> <strong>{String(evidence.acquisitionChannel)}</strong></div>
                    )}
                  </div>
                </div>
              )}
              {hasService && (
                <div style={{ background: "#ffffff", borderRadius: "8px", border: "1px solid #e2e8f0", overflow: "hidden" }}>
                  <div style={{ padding: "8px 12px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                    <strong style={{ fontSize: "11px", color: "#0f172a", textTransform: "uppercase" }}>Support &amp; Feedback</strong>
                  </div>
                  <div style={{ padding: "10px 12px", display: "grid", gap: "6px", fontSize: "11px" }}>
                    {evidence.supportTickets90d !== undefined && (
                      <div><span style={{ color: "#64748b" }}>Support Tickets (90d):</span> <strong>{evidence.supportTickets90d}</strong></div>
                    )}
                    {evidence.escalations90d !== undefined && (
                      <div><span style={{ color: "#64748b" }}>Escalations (90d):</span> <strong>{evidence.escalations90d}</strong></div>
                    )}
                    {evidence.csat !== undefined && (
                      <div><span style={{ color: "#64748b" }}>Satisfaction Score:</span> <strong>{evidence.csat}</strong></div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Why Attention & Next Action */}
          <div
            style={{
              background: isChurned ? "#fef2f2" : "#f8fafc",
              borderRadius: "8px",
              border: isChurned ? "1px solid #fecaca" : "1px solid #e2e8f0",
              padding: "12px 14px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <CircleAlert style={{ width: 14, height: 14, color: isChurned ? "#dc2626" : "#6246ea" }} />
              <strong style={{ fontSize: "11.5px", color: isChurned ? "#991b1b" : "#0f172a", textTransform: "uppercase" }}>
                What to Notice &amp; Suggested Next Step
              </strong>
            </div>
            <p style={{ margin: 0, fontSize: "11.5px", color: isChurned ? "#7f1d1d" : "#334155", lineHeight: 1.5 }}>
              {hasChurnFlag
                ? isChurned
                  ? `Your file records that this customer left. They belonged to the '${customer.segment || "General"}' group. Consider reviewing common reasons customers in this group leave.`
                  : `This customer is currently active in the '${customer.segment || "General"}' group. Keeping track of how their group performs helps spot retention needs early.`
                : `This customer belongs to the '${customer.segment || "General"}' group with ${formatMoney(customer.revenue)} in recorded spend across ${customer.sourceRecordCount ?? 1} record(s).`}
            </p>
          </div>

          {/* Level 2 / 3 Progressive Disclosure: Additional Fields */}
          {recordedEntries.length > 0 && (
            <div style={{ borderTop: "1px solid #e2e8f0", paddingTop: "8px" }}>
              <button
                type="button"
                onClick={() => setShowAllFields(!showAllFields)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  fontSize: "11.5px",
                  color: "#6246ea",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                }}
              >
                <span>View all recorded file details ({recordedEntries.length} fields)</span>
                {showAllFields ? <ChevronUp style={{ width: 14, height: 14 }} /> : <ChevronDown style={{ width: 14, height: 14 }} />}
              </button>
              {showAllFields && (
                <div style={{ marginTop: "8px", background: "#f8fafc", padding: "10px 12px", borderRadius: "6px", border: "1px solid #e2e8f0", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "6px", fontSize: "11px" }}>
                  {recordedEntries.map(([key, val]) => (
                    <div key={key}>
                      <span style={{ color: "#64748b" }}>{key}:</span> <strong>{String(val)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Action */}
          {customer.segment && onStageCohortAction && (
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", paddingTop: "8px", borderTop: "1px solid #e2e8f0" }}>
              <button
                className="control-button primary"
                onClick={() => {
                  onStageCohortAction(customer.segment);
                  onOpenChange(false);
                }}
              >
                <UsersRound style={{ width: 13, height: 13 }} />
                Plan Action for &apos;{customer.segment}&apos; Group <ArrowRight style={{ width: 13, height: 13 }} />
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
