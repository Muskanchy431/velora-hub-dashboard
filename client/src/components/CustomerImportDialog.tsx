import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { FileSpreadsheet, UploadCloud } from "lucide-react";
import { ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";

type CustomerImportDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
};

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("The selected file could not be read."));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(file);
  });
}

export function CustomerImportDialog({ open, onOpenChange, onImported }: CustomerImportDialogProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const importer = trpc.intelligence.importSpreadsheet.useMutation({
    onSuccess: result => {
      toast.success(`${result.imported.toLocaleString()} customer profiles imported.`, { description: "The Customers workspace now uses the validated records from this upload." });
      setFile(null);
      onOpenChange(false);
      onImported();
    },
    onError: error => toast.error("Import could not be completed", { description: error.message }),
  });
  const selectFile = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    if (!selected) return;
    if (!/\.(csv|xlsx|xls|tsv|txt|json)$/i.test(selected.name)) { toast.error("Choose a .csv, .xlsx, .xls, .tsv, .txt, or .json file."); return; }
    if (selected.size > 100_000_000) { toast.error("The file must be 100 MB or smaller."); return; }
    setFile(selected);
  };
  const submit = async () => {
    if (!file) return;
    try {
      const contentType = file.type || "application/octet-stream";
      await importer.mutateAsync({ fileName: file.name, contentType, payloadBase64: await toBase64(file) });
    } catch { /* handled by mutation */ }
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="max-w-[520px] p-0 overflow-hidden"><div className="import-band"><FileSpreadsheet /><div><span>DATA IMPORT</span><strong>Bring your customer data into Velora</strong></div></div><div className="p-6"><DialogHeader><DialogTitle>Upload a dataset file</DialogTitle><DialogDescription>Every row is checked before import. The whole file is rejected if any required value is invalid, so partial customer data never enters the workspace.</DialogDescription></DialogHeader><div className="import-guidance"><strong>Required columns</strong><p><code>External ID</code>, <code>Name</code>, <code>Segment</code>, and <code>Risk Score</code>. Optional: Email, Lifecycle Stage, CLV, Primary Signal.</p></div><button className="upload-dropzone" onClick={() => fileInput.current?.click()} disabled={importer.isPending}><UploadCloud /><strong>{file ? file.name : "Select spreadsheet"}</strong><span>{file ? `${(file.size / 1024).toFixed(1)} KB · ready to validate` : "CSV, XLSX, TSV, or JSON · 100 MB maximum"}</span></button><input ref={fileInput} className="sr-only" type="file" accept=".csv,.xlsx,.xls,.tsv,.txt,.json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={selectFile} /><button className="dialog-action" disabled={!file || importer.isPending} onClick={submit}>{importer.isPending ? "Validating & importing…" : "Validate and import customers"}<UploadCloud /></button></div></DialogContent></Dialog>;
}
