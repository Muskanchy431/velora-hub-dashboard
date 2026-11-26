import axios from "axios";
import JSZip from "jszip";
import fs from "fs";
import os from "os";
import path from "path";
import * as XLSX from "xlsx";
import { 
  parseDatasetSpreadsheet, 
  profileDataset, 
  assessQuality, 
  assessReadiness, 
  deriveCustomers, 
  type DatasetMapping,
  type DatasetRow 
} from "./datasetPipeline";

export interface SampleDatasetMeta {
  id: "telco" | "retail" | "bank";
  title: string;
  industry: string;
  sizeLabel: string;
  approxRecordCount: number;
  description: string;
  sourceUrl: string;
  infoUrl?: string;
  capabilities: string[];
  limitation: string;
  suggestedMapping: DatasetMapping;
}

export const SAMPLE_DATASETS: Record<"telco" | "retail" | "bank", SampleDatasetMeta> = {
  telco: {
    id: "telco",
    title: "IBM Telco Customer Churn",
    industry: "Telecommunications",
    sizeLabel: "7,043 customer records, 21 columns",
    approxRecordCount: 7043,
    description: "Explore customer retention, churn behavior, subscription patterns, customer characteristics, and revenue exposure using a telecommunications customer dataset.",
    sourceUrl: "https://raw.githubusercontent.com/IBM/telco-customer-churn-on-icp4d/master/data/Telco-Customer-Churn.csv",
    infoUrl: "https://github.com/IBM/telco-customer-churn-on-icp4d",
    capabilities: [
      "Observed customer churn analysis.",
      "Supervised churn classification.",
      "Customer risk segmentation.",
      "Contract-based churn analysis.",
      "Tenure analysis.",
      "Customer revenue analysis.",
      "Retention opportunity identification.",
      "Customer-level investigation.",
    ],
    limitation: "The dataset contains an observed churn label but does not provide a proper future prediction observation window. Do not claim that predictions are validated against future business outcomes.",
    suggestedMapping: {
      customerId: "customerID",
      churned: "Churn",
      contract: "Contract",
      tenure: "tenure",
      monthlyCharges: "MonthlyCharges",
      totalCharges: "TotalCharges",
      internetService: "InternetService",
      paymentMethod: "PaymentMethod",
      segment: "Contract",
    },
  },
  retail: {
    id: "retail",
    title: "UCI Online Retail II",
    industry: "E-commerce and Retail",
    sizeLabel: "1,067,371 transaction records",
    approxRecordCount: 1067371,
    description: "Explore historical purchasing behavior, customer value, repeat transactions, purchase inactivity, and revenue patterns using real online retail transaction data.",
    sourceUrl: "https://archive.ics.uci.edu/static/public/502/online+retail+ii.zip",
    infoUrl: "https://archive.ics.uci.edu/dataset/502/online+retail",
    capabilities: [
      "RFM customer segmentation.",
      "Recency, frequency and monetary analysis.",
      "Repeat purchase behavior.",
      "Customer purchasing journeys.",
      "Revenue analysis.",
      "Product and transaction analysis.",
      "Customer lifetime value estimation.",
      "Purchase inactivity detection.",
      "Customer retention opportunities.",
    ],
    limitation: "This dataset does not contain an explicit churn label. Any inactivity-based churn classification must use a clearly disclosed analytical threshold. It must be labelled as a derived inactivity signal, not observed churn.",
    suggestedMapping: {
      customerId: "Customer ID",
      orderId: "Invoice",
      date: "InvoiceDate",
      revenue: "LineTotal",
      totalCharges: "LineTotal",
      segment: "Country",
      primarySignal: "Description",
      activity: "Quantity",
    },
  },
  bank: {
    id: "bank",
    title: "UCI Bank Marketing — bank-additional-full.csv",
    industry: "Banking and Financial Services",
    sizeLabel: "41,188 records, 20 input variables and one outcome variable",
    approxRecordCount: 41188,
    description: "Explore customer characteristics, marketing interactions, campaign engagement, and subscription outcomes using historical banking campaign data.",
    sourceUrl: "https://archive.ics.uci.edu/static/public/222/bank+marketing.zip",
    infoUrl: "https://archive.ics.uci.edu/dataset/222/bank+marketing",
    capabilities: [
      "Customer segmentation.",
      "Campaign effectiveness analysis.",
      "Subscription response analysis.",
      "Customer targeting.",
      "Campaign engagement.",
      "Contact frequency analysis.",
      "Response prediction.",
      "Marketing performance analysis.",
      "Customer-level investigation.",
    ],
    limitation: "The target variable represents whether a customer subscribed to a term deposit. It is not a churn label. When predicting pre-contact response, exclude call duration from predictive features because it is only known after the call. Prevent target leakage and disclose the prediction scenario.",
    suggestedMapping: {
      customerId: "client_id",
      segment: "job",
      lifecycleStage: "education",
      activity: "campaign",
      primarySignal: "marital",
    },
  },
};

const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const CACHE_DIR = isServerless
  ? path.join(os.tmpdir(), "velora-sample-cache")
  : path.join(process.cwd(), "data", "sample_cache");

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

const MAX_EXTRACTED_SAMPLE_BYTES = 150_000_000;

async function extractZipBufferSafely(zipEntry: JSZip.JSZipObject, label: string): Promise<Buffer> {
  const buf = await zipEntry.async("nodebuffer");
  if (buf.length > MAX_EXTRACTED_SAMPLE_BYTES) {
    throw new Error(`Sample archive entry '${label}' exceeded the maximum safe size limit.`);
  }
  return buf;
}

function enrichRetailCsvWithLineTotal(csvBuffer: Buffer): Buffer {
  const wb = XLSX.read(csvBuffer, { type: "buffer", raw: true, cellFormula: false, cellHTML: false, cellNF: false, cellStyles: false, WTF: false, sheetRows: 50_005 });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return csvBuffer;
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[sheetName], { defval: "" });
  if (!rows.length || "LineTotal" in rows[0]) return csvBuffer;
  const enriched = rows.map(row => {
    const qty = Number(row.Quantity ?? 0);
    const price = Number(row.Price ?? 0);
    const lineTotal = Number.isFinite(qty) && Number.isFinite(price)
      ? Math.round(qty * price * 100) / 100
      : 0;
    return { ...row, LineTotal: lineTotal.toFixed(2) };
  });
  const outSheet = XLSX.utils.json_to_sheet(enriched);
  return Buffer.from(XLSX.utils.sheet_to_csv(outSheet), "utf-8");
}

function resolveLocalSampleFile(fileName: string): Buffer | null {
  const candidates = [
    path.join(process.cwd(), "client", "public", "samples", fileName),
    path.join(process.cwd(), "dist", "public", "samples", fileName),
    path.join(CACHE_DIR, fileName),
  ];
  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath);
    }
  }
  return null;
}

/**
 * Downloads or retrieves cached buffer for sample datasets.
 */
export async function getSampleDatasetBuffer(sampleId: "telco" | "retail" | "bank"): Promise<{
  fileName: string;
  buffer: Buffer;
  mapping: DatasetMapping;
}> {
  ensureCacheDir();
  const meta = SAMPLE_DATASETS[sampleId];
  if (!meta) throw new Error(`Unknown sample dataset ID: ${sampleId}`);

  if (sampleId === "telco") {
    const localBuf = resolveLocalSampleFile("Telco-Customer-Churn.csv");
    if (localBuf) {
      return {
        fileName: "Telco-Customer-Churn.csv",
        buffer: localBuf,
        mapping: meta.suggestedMapping,
      };
    }
    const cachedFile = path.join(CACHE_DIR, "Telco-Customer-Churn.csv");
    const res = await axios.get(meta.sourceUrl, { responseType: "arraybuffer", timeout: 30000 });
    const buf = Buffer.from(res.data);
    fs.writeFileSync(cachedFile, buf);
    return {
      fileName: "Telco-Customer-Churn.csv",
      buffer: buf,
      mapping: meta.suggestedMapping,
    };
  }

  if (sampleId === "bank") {
    const localBuf = resolveLocalSampleFile("bank-additional-full.csv");
    if (localBuf) {
      return {
        fileName: "bank-additional-full.csv",
        buffer: localBuf,
        mapping: meta.suggestedMapping,
      };
    }
    const cachedCsv = path.join(CACHE_DIR, "bank-additional-full.csv");

    const res = await axios.get(meta.sourceUrl, { responseType: "arraybuffer", timeout: 60000 });
    const outerZipBuf = Buffer.from(res.data);
    const outerZip = await JSZip.loadAsync(outerZipBuf);
    const innerZipFile = outerZip.file("bank-additional.zip");
    if (!innerZipFile) {
      throw new Error("Could not find bank-additional.zip inside bank marketing archive.");
    }
    const innerZipBuf = await extractZipBufferSafely(innerZipFile, "bank-additional.zip");
    const innerZip = await JSZip.loadAsync(innerZipBuf);
    const csvFile = innerZip.file("bank-additional/bank-additional-full.csv");
    if (!csvFile) {
      throw new Error("Could not find bank-additional-full.csv inside bank-additional.zip.");
    }

    const csvBuf = await extractZipBufferSafely(csvFile, "bank-additional-full.csv");
    const csvText = csvBuf.toString("utf-8");
    // Prepend client_id column to guarantee exact entity identifier
    const lines = csvText.split(/\r?\n/).filter(l => l.trim().length > 0);
    const header = lines[0];
    const newHeader = `"client_id";${header}`;
    const newLines = [newHeader];
    for (let i = 1; i < lines.length; i++) {
      const clientId = `"BANK_${String(i).padStart(5, "0")}"`;
      newLines.push(`${clientId};${lines[i]}`);
    }
    const processedBuf = Buffer.from(newLines.join("\n"), "utf-8");
    fs.writeFileSync(cachedCsv, processedBuf);

    return {
      fileName: "bank-additional-full.csv",
      buffer: processedBuf,
      mapping: meta.suggestedMapping,
    };
  }

  if (sampleId === "retail") {
    const localBuf = resolveLocalSampleFile("online_retail_II.csv");
    const cachedFile = path.join(CACHE_DIR, "online_retail_II.csv");
    if (localBuf) {
      const firstLine = localBuf.subarray(0, 512).toString("utf-8").split(/\r?\n/)[0] ?? "";
      const readyBuf = firstLine.includes("LineTotal") ? localBuf : enrichRetailCsvWithLineTotal(localBuf);
      return {
        fileName: "online_retail_II.csv",
        buffer: readyBuf,
        mapping: meta.suggestedMapping,
      };
    }

    // Try downloading the official zip
    try {
      const res = await axios.get(meta.sourceUrl, { responseType: "arraybuffer", timeout: 90000 });
      const zipBuf = Buffer.from(res.data);
      const zip = await JSZip.loadAsync(zipBuf);
      const excelFile = zip.file("online_retail_II.xlsx") || Object.values(zip.files).find(f => f.name.endsWith(".xlsx"));
      if (!excelFile) {
        throw new Error("Could not find online_retail_II.xlsx in UCI Online Retail II archive.");
      }
      const excelBuf = await extractZipBufferSafely(excelFile, excelFile.name);
      // Read Year 2009-2010 sheet
      const workbook = XLSX.read(excelBuf, { type: "buffer", cellFormula: false, cellHTML: false, sheetRows: 50000 });
      const sheetName = workbook.SheetNames[0] || "Year 2009-2010";
      const csvData = XLSX.utils.sheet_to_csv(workbook.Sheets[sheetName]);
      const csvBuf = enrichRetailCsvWithLineTotal(Buffer.from(csvData, "utf-8"));
      fs.writeFileSync(cachedFile, csvBuf);
      return {
        fileName: "online_retail_II.csv",
        buffer: csvBuf,
        mapping: meta.suggestedMapping,
      };
    } catch (e: any) {
      console.warn("[SampleDatasets] Direct retail download note:", e.message);
      // If direct download of 45MB is constrained, check if we have a generated sample
      const fallbackFile = path.join(CACHE_DIR, "online_retail_sample.csv");
      if (fs.existsSync(fallbackFile)) {
        return {
          fileName: "online_retail_sample.csv",
          buffer: fs.readFileSync(fallbackFile),
          mapping: meta.suggestedMapping,
        };
      }
      throw new Error(`Failed to retrieve UCI Online Retail II: ${e.message}. You can download the zip directly from ${meta.sourceUrl} and upload it.`);
    }
  }

  throw new Error(`Unsupported sample dataset: ${sampleId}`);
}
