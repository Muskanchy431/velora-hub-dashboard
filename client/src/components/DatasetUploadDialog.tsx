import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { CheckCircle2, Database, FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";
import { ChangeEvent, useMemo, useRef, useState, useEffect } from "react";
import { toast } from "sonner";

type DatasetUploadDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmed: () => void;
  initialFile?: File | null;
};

const mappingFields = [
  ["customerId", "Customer ID", "Required for customer-level intelligence"],
  ["name", "Name", "Customer display name"],
  ["email", "Email", "Customer contact"],
  ["date", "Date", "Event or transaction date"],
  ["revenue", "Revenue", "Amount, sales, or transaction value"],
  ["monthlyCharges", "Monthly Charges", "Recurring monthly charge or revenue"],
  ["totalCharges", "Total Charges", "Cumulative customer charges or revenue"],
  ["contract", "Contract", "Commitment or contract type"],
  ["tenure", "Tenure", "Months active or customer tenure"],
  ["internetService", "Internet Service", "Service category"],
  ["paymentMethod", "Payment Method", "Billing or payment method"],
  ["orderId", "Order ID", "Order or transaction identifier"],
  ["lifecycleStage", "Lifecycle Stage", "Lifecycle or status field"],
  ["churned", "Observed Churn", "Churn, cancellation, or outcome field"],
  ["riskScore", "Risk Score", "Dataset-provided score only"],
  ["segment", "Segment", "Segment, tier, plan, or group"],
  ["region", "Region", "Location, market, or geography"],
  ["primarySignal", "Primary Signal", "Source reason or risk signal"],
  ["activity", "Activity", "Event, action, usage, or engagement"],
] as const;

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The selected file could not be read."));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(file);
  });
}

export function DatasetUploadDialog({ open, onOpenChange, onConfirmed, initialFile }: DatasetUploadDialogProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const utils = trpc.useUtils();
  const profileMutation = trpc.dataset.preview.useMutation({ onError: error => toast.error("Dataset could not be profiled", { description: error.message }) });
  const confirmMutation = trpc.dataset.confirm.useMutation({
    onSuccess: async result => {
      await utils.invalidate();
      toast.success("Customer intelligence activated", { description: `${result.customerCount.toLocaleString()} customer entities were derived from ${result.rowCount.toLocaleString()} source rows.` });
      setPreview(null); setFile(null); setMapping({}); onOpenChange(false); onConfirmed();
    },
    onError: error => toast.error("Dataset confirmation failed", { description: error.message }),
  });
  const selectedColumns = useMemo(() => preview?.columns?.map((column: { name: string }) => column.name) ?? [], [preview]);

  const processFile = async (selected: File) => {
    if (!/\.(csv|xlsx|xls|tsv|txt|json)$/i.test(selected.name)) {
      toast.error("Choose a .csv, .xlsx, .xls, .tsv, .txt, or .json file.");
      return;
    }
    if (selected.size > 100_000_000) {
      toast.error("The file must be 100 MB or smaller.");
      return;
    }
    setFile(selected); setPreview(null); setMapping({});
    try {
      const response = await profileMutation.mutateAsync({ fileName: selected.name, payloadBase64: await toBase64(selected) });
      setPreview(response);
      setMapping(response.suggestedMapping as Record<string, string>);
    } catch { /* mutation handler shows the error */ }
  };

  useEffect(() => {
    if (open && initialFile) {
      processFile(initialFile);
    }
  }, [open, initialFile]);

  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    if (!selected) return;
    await processFile(selected);
  };

  const confirm = async () => {
    if (!file || !mapping.customerId) { toast.error("Map a Customer ID before confirming the dataset."); return; }
    try {
      const contentType = file.type || (
        file.name.endsWith(".csv") ? "text/csv" :
        file.name.endsWith(".json") ? "application/json" :
        file.name.endsWith(".tsv") ? "text/tab-separated-values" :
        file.name.endsWith(".xlsx") ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" :
        "application/octet-stream"
      );
      await confirmMutation.mutateAsync({
        fileName: file.name,
        contentType,
        payloadBase64: await toBase64(file),
        mapping,
      });
    } catch { /* mutation handler shows the error */ }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="dataset-dialog"><div className="dataset-dialog-banner"><Database /><div><span>ACTIVE DATASET</span><strong>Turn your customer data into intelligence</strong></div></div><div className="dataset-dialog-body"><DialogHeader><DialogTitle>Upload Dataset</DialogTitle><DialogDescription>Upload a CSV, XLSX, TSV, or JSON file. Velora profiles the actual columns, suggests mappings, shows data quality and readiness, and only calculates analyses supported by the confirmed data.</DialogDescription></DialogHeader>
    <div className="dataset-steps"><span className="complete">1. Upload</span><span className={preview ? "complete" : ""}>2. Profile & mapping</span><span className={preview ? "complete" : ""}>3. Confirm</span></div>
    <label className="dataset-dropzone" aria-disabled={profileMutation.isPending || confirmMutation.isPending}><UploadCloud /><strong>{file ? file.name : "Upload your customer dataset"}</strong><span>{profileMutation.isPending ? "Profiling columns…" : file ? `${(file.size / 1024).toFixed(1)} KB · profile ready to review` : "CSV, XLSX, TSV, or JSON · 100 MB maximum"}</span><input ref={fileInput} className="sr-only" type="file" accept=".csv,.xlsx,.xls,.tsv,.txt,.json,text/csv,text/tab-separated-values,text/plain,application/json,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={selectFile} disabled={profileMutation.isPending || confirmMutation.isPending} /></label>
    {preview && <div className="dataset-review"><div className="dataset-summary"><div><strong>{preview.rowCount.toLocaleString()}</strong><span>source rows</span></div><div><strong>{preview.columns.length}</strong><span>detected columns</span></div><div><strong>{preview.quality.duplicateCustomerIds === null ? "—" : preview.quality.duplicateCustomerIds}</strong><span>duplicate IDs</span></div></div>
      <section className="mapping-section"><div className="dataset-section-title"><div><b>Confirm column mapping</b><span>Suggestions are semantic only. Correct them before the dataset becomes active.</span></div></div><div className="mapping-grid">{mappingFields.map(([field, label, hint]) => <label key={field}><span><b>{label}</b><small>{hint}</small></span><select value={mapping[field] ?? ""} onChange={event => setMapping(current => ({ ...current, [field]: event.target.value }))}><option value="">Not mapped</option>{selectedColumns.map((column: string) => <option key={column} value={column}>{column}</option>)}</select></label>)}</div></section>
      <section className="quality-section"><div className="dataset-section-title"><div><b>Data quality</b><span>{preview.quality.requiredMappingIssues.length ? preview.quality.requiredMappingIssues.join(" ") : "Customer identity mapping is present. Review missing values before confirming."}</span></div></div><div className="quality-pills"><span><CheckCircle2 /> {preview.quality.blankRows} blank rows</span><span><CheckCircle2 /> {preview.quality.duplicateCustomerIds ?? "ID not mapped"} duplicate customer IDs</span></div></section>
      <section className="readiness-section"><div className="dataset-section-title"><div><b>Analytical readiness</b><span>Only ready or limited analyses will appear after confirmation.</span></div></div><div className="readiness-grid">{Object.entries(preview.readiness).map(([name, item]: [string, any]) => <div key={name} className={`readiness-item ${item.status}`}><b>{name.replace(/([A-Z])/g, " $1")}</b><span>{item.status}</span><small>{item.reason}</small></div>)}</div></section>
      <details className="dataset-preview"><summary>Preview first {preview.previewRows.length} source rows</summary><div>{preview.previewRows.map((row: Record<string, unknown>, index: number) => <pre key={index}>{JSON.stringify(row, null, 2)}</pre>)}</div></details>
      <button className="dialog-action" onClick={confirm} disabled={!mapping.customerId || confirmMutation.isPending}>{confirmMutation.isPending ? <><Loader2 className="animate-spin" /> Building customer intelligence…</> : <><CheckCircle2 /> Confirm dataset & build intelligence</>}</button>
    </div>}
  </div></DialogContent></Dialog>;
}
