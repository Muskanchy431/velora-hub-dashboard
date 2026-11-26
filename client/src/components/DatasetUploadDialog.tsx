import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { saveWorkspaceSnapshot } from "@/lib/workspaceCache";
import { trpc } from "@/lib/trpc";
import { CheckCircle2, Database, Loader2, UploadCloud } from "lucide-react";
import { ChangeEvent, useMemo, useRef, useState, useEffect } from "react";
import { toast } from "sonner";

type DatasetUploadDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmed: () => void;
  initialFile?: File | null;
};

const mappingFields = [
  ["customerId", "Customer ID", "Unique identifier for each customer (required)"],
  ["name", "Customer Name", "Display name for the customer"],
  ["email", "Email", "Customer email address"],
  ["date", "Date", "Purchase, signup, or activity date"],
  ["revenue", "Revenue / Spend", "Sale amount or transaction value"],
  ["monthlyCharges", "Monthly Spend", "Recurring monthly charge"],
  ["totalCharges", "Total Spend", "Total amount spent over time"],
  ["contract", "Plan or Contract", "Subscription or contract type"],
  ["tenure", "Customer Tenure", "How long they have been a customer (months)"],
  ["internetService", "Service Type", "Product or service category"],
  ["paymentMethod", "Payment Method", "How the customer pays"],
  ["orderId", "Order / Invoice ID", "Order or transaction reference"],
  ["lifecycleStage", "Customer Stage", "Lifecycle or account status"],
  ["churned", "Left / Cancelled", "Whether the customer left or cancelled"],
  ["riskScore", "Existing Risk Score", "Risk or health score from your source system"],
  ["segment", "Customer Group", "Tier, category, plan, or customer group"],
  ["region", "Region / Country", "Location or market"],
  ["primarySignal", "Key Reason / Note", "Primary reason or note in your file"],
  ["activity", "Customer Activity", "Usage, purchases, or interactions"],
] as const;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
  }
  return btoa(binary);
}

async function encodeSmartPayload(file: File): Promise<{
  payloadBase64: string;
  payloadEncoding: "base64" | "gzip-base64";
}> {
  const buffer = await file.arrayBuffer();
  // Compress payloads over 400 KB when browser supports CompressionStream so uploads stay comfortably under serverless body limits
  if (file.size > 400_000 && typeof CompressionStream !== "undefined") {
    try {
      const stream = new Blob([buffer]).stream().pipeThrough(new CompressionStream("gzip"));
      const compressed = await new Response(stream).arrayBuffer();
      if (compressed.byteLength < buffer.byteLength) {
        return {
          payloadBase64: arrayBufferToBase64(compressed),
          payloadEncoding: "gzip-base64",
        };
      }
    } catch {
      /* fallback to raw base64 */
    }
  }
  return {
    payloadBase64: arrayBufferToBase64(buffer),
    payloadEncoding: "base64",
  };
}

export function DatasetUploadDialog({ open, onOpenChange, onConfirmed, initialFile }: DatasetUploadDialogProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [encodedPayload, setEncodedPayload] = useState<{
    payloadBase64: string;
    payloadEncoding: "base64" | "gzip-base64";
  } | null>(null);
  const [preview, setPreview] = useState<any>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const utils = trpc.useUtils();

  const profileMutation = trpc.dataset.preview.useMutation({
    onError: error => toast.error("Could not read dataset", { description: error.message }),
  });

  const confirmMutation = trpc.dataset.confirm.useMutation({
    onSuccess: async result => {
      await utils.invalidate();
      toast.success("Your customer data is ready", {
        description: `${result.customerCount.toLocaleString()} customers loaded from ${result.rowCount.toLocaleString()} records.`,
      });
      setPreview(null);
      setFile(null);
      setEncodedPayload(null);
      setMapping({});
      onOpenChange(false);
      onConfirmed();
    },
    onError: error => toast.error("Could not activate dataset", { description: error.message }),
  });

  const selectedColumns = useMemo(
    () => preview?.columns?.map((column: { name: string }) => column.name) ?? [],
    [preview]
  );

  const processFile = async (selected: File) => {
    if (!/\.(csv|xlsx|xls|tsv|txt|json)$/i.test(selected.name)) {
      toast.error("Choose a .csv, .xlsx, .xls, .tsv, .txt, or .json file.");
      return;
    }
    if (selected.size === 0) {
      toast.error("The selected file is empty (0 bytes).");
      return;
    }
    if (selected.size > 100_000_000) {
      toast.error("The file must be 100 MB or smaller.");
      return;
    }
    setFile(selected);
    setPreview(null);
    setEncodedPayload(null);
    setMapping({});
    try {
      const encoded = await encodeSmartPayload(selected);
      const isHosted =
        typeof window !== "undefined" &&
        window.location.hostname !== "localhost" &&
        window.location.hostname !== "127.0.0.1";
      if (isHosted && encoded.payloadBase64.length > 4_200_000) {
        setFile(null);
        toast.error("File exceeds hosted upload limit", {
          description: `Compressed transfer size (${(encoded.payloadBase64.length / 1_000_000).toFixed(1)} MB) exceeds the 4.5 MB hosted serverless request limit. Upload a smaller CSV or sample file.`,
        });
        return;
      }
      setEncodedPayload(encoded);
      const response = await profileMutation.mutateAsync({
        fileName: selected.name,
        payloadBase64: encoded.payloadBase64,
        payloadEncoding: encoded.payloadEncoding,
      });
      setPreview(response);
      setMapping(response.suggestedMapping as Record<string, string>);
    } catch {
      setFile(null);
      setEncodedPayload(null);
    }
  };

  useEffect(() => {
    if (open && initialFile) {
      processFile(initialFile);
    }
  }, [open, initialFile]);

  const selectFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!selected) return;
    await processFile(selected);
  };

  const confirm = async () => {
    if (!file || !mapping.customerId) {
      toast.error("Please match a Customer ID column before continuing.");
      return;
    }
    try {
      const contentType =
        file.type ||
        (file.name.endsWith(".csv")
          ? "text/csv"
          : file.name.endsWith(".json")
          ? "application/json"
          : file.name.endsWith(".tsv")
          ? "text/tab-separated-values"
          : file.name.endsWith(".xlsx")
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "application/octet-stream");
      const cleanMapping = Object.fromEntries(
        Object.entries(mapping).filter(([, col]) => typeof col === "string" && col.trim().length > 0)
      );
      const payload = encodedPayload ?? (await encodeSmartPayload(file));
      await confirmMutation.mutateAsync({
        fileName: file.name,
        contentType,
        payloadBase64: payload.payloadBase64,
        payloadEncoding: payload.payloadEncoding,
        mapping: cleanMapping,
      });
      await saveWorkspaceSnapshot({
        kind: "upload",
        fileName: file.name,
        contentType,
        payloadBase64: payload.payloadBase64,
        payloadEncoding: payload.payloadEncoding,
        mapping: cleanMapping,
        modelTrained: false,
        updatedAt: Date.now(),
      });
    } catch {
      /* mutation handler shows the error */
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dataset-dialog">
        <div className="dataset-dialog-banner">
          <Database />
          <div>
            <span>CONNECT YOUR DATA</span>
            <strong>Turn your customer data into clear insights</strong>
          </div>
        </div>
        <div className="dataset-dialog-body">
          <DialogHeader>
            <DialogTitle>Upload Your Dataset</DialogTitle>
            <DialogDescription>
              Upload a CSV, Excel (XLSX / XLS), TSV, or JSON file. Velora checks your columns, recommends matches, and only turns on insights supported by your file.
            </DialogDescription>
          </DialogHeader>
          <div className="dataset-steps">
            <span className="complete">1. Upload file</span>
            <span className={preview ? "complete" : ""}>2. Match columns</span>
            <span className={preview ? "complete" : ""}>3. Start exploring</span>
          </div>
          <label className="dataset-dropzone" aria-disabled={profileMutation.isPending || confirmMutation.isPending}>
            <UploadCloud />
            <strong>{file ? file.name : "Drop your customer file here or click to browse"}</strong>
            <span>
              {profileMutation.isPending
                ? "Reading columns and checking data quality…"
                : file
                ? `${(file.size / 1024).toFixed(1)} KB · Ready to confirm`
                : "CSV, XLSX, XLS, TSV, or JSON"}
            </span>
            <input
              ref={fileInput}
              className="sr-only"
              type="file"
              accept=".csv,.xlsx,.xls,.tsv,.txt,.json,text/csv,text/tab-separated-values,text/plain,application/json,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={selectFile}
              disabled={profileMutation.isPending || confirmMutation.isPending}
            />
          </label>
          {preview && (
            <div className="dataset-review">
              <div className="dataset-summary">
                <div>
                  <strong>{preview.rowCount.toLocaleString()}</strong>
                  <span>records</span>
                </div>
                <div>
                  <strong>{preview.columns.length}</strong>
                  <span>columns found</span>
                </div>
                <div>
                  <strong>{preview.quality.duplicateCustomerIds === null ? "—" : preview.quality.duplicateCustomerIds}</strong>
                  <span>repeat IDs</span>
                </div>
              </div>
              <section className="mapping-section">
                <div className="dataset-section-title">
                  <div>
                    <b>Match your columns</b>
                    <span>Velora suggested these matches automatically. Change any match if needed before continuing.</span>
                  </div>
                </div>
                <div className="mapping-grid">
                  {mappingFields.map(([field, label, hint]) => (
                    <label key={field}>
                      <span>
                        <b>{label}</b>
                        <small>{hint}</small>
                      </span>
                      <select
                        value={mapping[field] ?? ""}
                        onChange={event =>
                          setMapping(current => {
                            const next = { ...current };
                            if (!event.target.value) {
                              delete next[field];
                            } else {
                              next[field] = event.target.value;
                            }
                            return next;
                          })
                        }
                      >
                        <option value="">Not in file</option>
                        {selectedColumns.map((column: string) => (
                          <option key={column} value={column}>
                            {column}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </section>
              <section className="quality-section">
                <div className="dataset-section-title">
                  <div>
                    <b>Data quality check</b>
                    <span>
                      {preview.quality.requiredMappingIssues.length
                        ? preview.quality.requiredMappingIssues.join(" ")
                        : "Customer ID matched. Review any missing values below."}
                    </span>
                  </div>
                </div>
                <div className="quality-pills">
                  <span>
                    <CheckCircle2 /> {preview.quality.blankRows} blank rows
                  </span>
                  <span>
                    <CheckCircle2 /> {preview.quality.duplicateCustomerIds ?? "ID not matched"} repeat customer IDs
                  </span>
                </div>
              </section>
              <section className="readiness-section">
                <div className="dataset-section-title">
                  <div>
                    <b>What Velora can show from this file</b>
                    <span>Features turn on automatically when your file has the needed columns.</span>
                  </div>
                </div>
                <div className="readiness-grid">
                  {Object.entries(preview.readiness).map(([name, item]: [string, any]) => (
                    <div key={name} className={`readiness-item ${item.status}`}>
                      <b>{name.replace(/([A-Z])/g, " $1")}</b>
                      <span>{item.status}</span>
                      <small>{item.reason}</small>
                    </div>
                  ))}
                </div>
              </section>
              <details className="dataset-preview">
                <summary>Preview first {preview.previewRows.length} rows (optional)</summary>
                <div>
                  {preview.previewRows.map((row: Record<string, unknown>, index: number) => (
                    <pre key={index}>{JSON.stringify(row, null, 2)}</pre>
                  ))}
                </div>
              </details>
              <button className="dialog-action" onClick={confirm} disabled={!mapping.customerId || confirmMutation.isPending}>
                {confirmMutation.isPending ? (
                  <>
                    <Loader2 className="animate-spin" /> Preparing your insights…
                  </>
                ) : (
                  <>
                    <CheckCircle2 /> Confirm &amp; open dashboard
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
