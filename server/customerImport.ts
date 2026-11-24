import * as XLSX from "xlsx";

export type ImportedCustomer = {
  externalId: string;
  name: string;
  email: string | null;
  segment: string;
  lifecycleStage: string | null;
  riskScore: number;
  customerLifetimeValue: number | null;
  primarySignal: string | null;
};

type RawRow = Record<string, unknown>;

const headerAliases: Record<keyof ImportedCustomer, string[]> = {
  externalId: ["external id", "externalid", "customer id", "customerid", "id"],
  name: ["name", "customer name", "customername"],
  email: ["email", "email address", "emailaddress"],
  segment: ["segment", "customer segment", "customersegment"],
  lifecycleStage: ["lifecycle stage", "lifecyclestage", "stage"],
  riskScore: ["risk score", "riskscore", "churn risk", "churnrisk"],
  customerLifetimeValue: ["clv", "customer lifetime value", "customerlifetimevalue", "lifetime value", "lifetimevalue"],
  primarySignal: ["primary signal", "primarysignal", "signal"],
};

function normalizedKey(value: string) {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function textValue(value: unknown) {
  return String(value ?? "").trim();
}

function readValue(row: RawRow, aliases: string[]) {
  const entry = Object.entries(row).find(([key]) => aliases.includes(normalizedKey(key)));
  return entry?.[1];
}

function readOptional(row: RawRow, aliases: string[]) {
  const value = textValue(readValue(row, aliases));
  return value || null;
}

function parseNumber(value: unknown) {
  const raw = textValue(value).replace(/[₹,$\s]/g, "").replace(/,/g, "");
  if (!raw) return null;
  const parsed = Number(raw.replace("%", ""));
  return Number.isFinite(parsed) ? parsed : null;
}

export function validateCustomerRows(rows: RawRow[]) {
  if (rows.length === 0) throw new Error("The uploaded file does not contain any customer rows.");
  if (rows.length > 10_000) throw new Error("The upload exceeds the 10,000-row import limit.");

  const errors: string[] = [];
  const profiles: ImportedCustomer[] = [];
  const seenIds = new Set<string>();

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    const externalId = textValue(readValue(row, headerAliases.externalId));
    const name = textValue(readValue(row, headerAliases.name));
    const segment = textValue(readValue(row, headerAliases.segment));
    const rawRisk = parseNumber(readValue(row, headerAliases.riskScore));
    const riskScore = rawRisk !== null && rawRisk >= 0 && rawRisk <= 1 ? rawRisk * 100 : rawRisk;
    const customerLifetimeValue = parseNumber(readValue(row, headerAliases.customerLifetimeValue));

    if (!externalId) errors.push(`Row ${rowNumber}: External ID (or Customer ID) is required.`);
    if (!name) errors.push(`Row ${rowNumber}: Name is required.`);
    if (!segment) errors.push(`Row ${rowNumber}: Segment is required.`);
    if (riskScore === null || riskScore < 0 || riskScore > 100) errors.push(`Row ${rowNumber}: Risk score must be a number from 0 to 100, or a decimal from 0 to 1.`);
    if (customerLifetimeValue !== null && customerLifetimeValue < 0) errors.push(`Row ${rowNumber}: CLV cannot be negative.`);
    if (externalId && seenIds.has(externalId)) errors.push(`Row ${rowNumber}: External ID ${externalId} appears more than once in this upload.`);
    if (externalId) seenIds.add(externalId);
    if (errors.length > 25) return;

    profiles.push({
      externalId,
      name,
      email: readOptional(row, headerAliases.email),
      segment,
      lifecycleStage: readOptional(row, headerAliases.lifecycleStage),
      riskScore: riskScore ?? 0,
      customerLifetimeValue,
      primarySignal: readOptional(row, headerAliases.primarySignal),
    });
  });

  if (errors.length) throw new Error(`Import blocked. Fix the following issues before retrying:\n${errors.slice(0, 25).join("\n")}`);
  return profiles;
}

export function parseCustomerSpreadsheet(fileName: string, buffer: Buffer) {
  const extension = fileName.toLowerCase().split(".").pop();
  if (extension !== "csv" && extension !== "xlsx") throw new Error("Only .csv and .xlsx files are supported.");
  const workbook = XLSX.read(buffer, { type: "buffer", raw: true });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) throw new Error("The uploaded spreadsheet does not contain a worksheet.");
  const rows = XLSX.utils.sheet_to_json<RawRow>(workbook.Sheets[firstSheet], { defval: "" });
  return validateCustomerRows(rows);
}
