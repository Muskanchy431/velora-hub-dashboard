import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowRight, CheckCircle2, CircleAlert, Sparkles } from "lucide-react";

export type InsightDialogData = {
  kind: "risk" | "alert" | "recommendation";
  title: string;
  detail: string;
  score?: string;
};

export function InsightDialog({ item, onOpenChange }: { item: InsightDialogData | null; onOpenChange: (open: boolean) => void }) {
  const risk = item?.kind === "risk";
  const alert = item?.kind === "alert";
  return (
    <Dialog open={Boolean(item)} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[510px] overflow-hidden border-[#e5e1ff] p-0 shadow-2xl">
        {item && <>
          <div className={`insight-dialog-band ${risk ? "risk" : alert ? "alert" : "recommendation"}`}><span>{risk ? "RISK INTELLIGENCE" : alert ? "LIVE ALERT" : "RECOMMENDED ACTION"}</span><div className="insight-orbit" /></div>
          <div className="p-6">
            <DialogHeader><DialogTitle className="text-xl font-bold tracking-tight text-[#15182e]">{item.title}</DialogTitle><DialogDescription className="pt-2 text-sm leading-6 text-[#687086]">{item.detail}</DialogDescription></DialogHeader>
            <div className="insight-evidence"><div><span>Evidence Status</span><strong>{item.score ? "Audited" : "Descriptive"}</strong></div><div><span>{risk ? "Risk Metric" : alert ? "Impact Metric" : "Target Metric"}</span><strong>{item.score ?? "—"}</strong></div><div><span>Evaluation</span><strong>Dataset Snapshot</strong></div></div>
            <div className="insight-next"><div className="insight-next-icon">{risk ? <CircleAlert /> : alert ? <CheckCircle2 /> : <Sparkles />}</div><div><strong>{risk ? "Priority intervention" : alert ? "Recommended response" : "Action plan"}</strong><p>{risk ? "Review the customer’s signal pattern and assign a retention owner." : alert ? "Review the affected audience and route the alert to the responsible team." : "Open the response playbook and launch the recommended outreach."}</p></div></div>
            <button className="dialog-action" onClick={() => onOpenChange(false)}>{risk ? "Open customer profile" : alert ? "Review alert details" : "Continue to playbook"}<ArrowRight /></button>
          </div>
        </>}
      </DialogContent>
    </Dialog>
  );
}
