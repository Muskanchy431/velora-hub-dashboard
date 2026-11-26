import * as XLSX from "xlsx";
import type { DatasetCapabilityProfile } from "./evidenceEngine";

export type DatasetRow = Record<string, unknown>;

export type DatasetField =
  | "customerId"
  | "name"
  | "email"
  | "date"
  | "revenue"
  | "monthlyCharges"
  | "totalCharges"
  | "contract"
  | "tenure"
  | "internetService"
  | "paymentMethod"
  | "orderId"
  | "lifecycleStage"
  | "churned"
  | "riskScore"
  | "segment"
  | "region"
  | "primarySignal"
  | "activity";

export type DatasetMapping = Partial<Record<DatasetField, string>>;

export type ColumnProfile = {
  name: string;
  nonEmptyCount: number;
  missingRate: number;
  uniqueCount: number;
  inferredType: "number" | "date" | "boolean" | "text";
  sampleValues: string[];
  suggestedField?: DatasetField;
  confidence?: "high" | "medium" | "low";
};

export type QualityReport = {
  rowCount: number;
  blankRows: number;
  duplicateCustomerIds: number | null;
  requiredMappingIssues: string[];
  columnMissingRates: Array<{ column: string; missingRate: number }>;
};

export type ReadinessStatus = "ready" | "limited" | "unavailable";
export type EvidenceStatus = "AVAILABLE" | "PARTIALLY AVAILABLE" | "UNAVAILABLE" | "NOT CONFIGURED" | "NOT TRAINED";

export type ReadinessItem = { status: ReadinessStatus; evidenceStatus?: EvidenceStatus; reason: string; requiredFields: DatasetField[] };
export type ReadinessReport = Record<"customerProfiles" | "revenue" | "segments" | "journeys" | "observedChurn" | "predictions" | "risk" | "alerts", ReadinessItem>;

export type DerivedCustomer = {
  externalId: string;
  name: string | null;
  email: string | null;
  segment: string | null;
  region: string | null;
  lifecycleStage: string | null;
  churned: string | null;
  riskScore: number | null;
  revenue: number | null;
  orderCount: number;
  firstObservedAt: Date | null;
  lastObservedAt: Date | null;
  primarySignal: string | null;
  sourceRecordCount: number;
};

const aliases: Record<DatasetField, string[]> = {
  customerId: [
    "customer id", "customerid", "customer_id", "customer", "user id", "userid", "user_id",
    "account id", "accountid", "account_id", "client id", "clientid", "client_id",
    "member id", "memberid", "member_id", "subscriber id", "subscriberid", "subscriber_id",
    "uid", "uuid", "cid", "id", "cust_id", "custid", "phone", "phone number", "mobile", "contact"
  ],
  name: ["name", "customer name", "customername", "customer_name", "full name", "fullname", "full_name", "client name", "client_name", "first name", "firstname", "display name", "user name"],
  email: ["email", "email address", "emailaddress", "email_address", "e mail", "mail", "contact email"],
  date: ["date", "transaction date", "transactiondate", "transaction_date", "order date", "orderdate", "order_date", "event date", "eventdate", "activity date", "created at", "createdat", "created_at", "timestamp", "signup date"],
  revenue: ["revenue", "amount", "total amount", "totalamount", "total_amount", "sales", "sale amount", "order value", "transaction value", "spend", "charges", "charge", "price", "mrr", "arr", "total"],
  monthlyCharges: ["monthly charges", "monthly charge", "monthlycharges", "monthly_charges", "recurring revenue", "recurring charge"],
  totalCharges: ["total charges", "total charge", "totalcharges", "total_charges", "cumulative revenue", "lifetime revenue", "total spend"],
  contract: ["contract", "contract type", "commitment", "commitment type", "term", "subscription plan"],
  tenure: ["tenure", "tenure months", "months active", "customer tenure", "tenure_months", "months"],
  internetService: ["internet service", "internetservice", "internet_service", "service type", "service"],
  paymentMethod: ["payment method", "paymentmethod", "payment_method", "billing method"],
  orderId: ["order id", "orderid", "order_id", "transaction id", "transactionid", "transaction_id", "invoice id", "invoiceid", "invoice_id", "purchase id"],
  lifecycleStage: ["lifecycle stage", "lifecyclestage", "lifecycle_stage", "stage", "customer stage", "status"],
  churned: ["churned", "churn", "is churned", "ischurned", "is_churned", "churn_label", "attrition", "exited", "cancelled", "canceled", "cancellation date", "subscription status"],
  riskScore: ["risk score", "riskscore", "risk_score", "churn risk", "churnrisk", "health score", "healthscore", "score"],
  segment: ["segment", "customer segment", "customersegment", "customer_segment", "tier", "plan", "group", "category", "type"],
  region: ["region", "country", "location", "state", "city", "market", "geography", "zone"],
  primarySignal: ["primary signal", "primarysignal", "primary_signal", "signal", "risk signal", "reason", "reason code", "notes"],
  activity: ["activity", "event", "event name", "eventname", "event_type", "action", "login", "engagement", "usage"],
};

const MONETARY_FIELDS = new Set<DatasetField>(["revenue", "monthlyCharges", "totalCharges"]);
const NON_MONETARY_INDICATORS = new Set([
  "idx", "index", "cpi", "euribor", "euribor3m", "rate", "ratio", "pct",
  "percent", "percentage", "variance", "var", "conf", "employed",
  "count", "qty", "quantity", "days", "age", "duration", "score", "flag", "code", "id",
]);
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/[._-]+/g, " ").replace(/\s+/g, " ");
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeRowObject(raw: unknown): DatasetRow {
  const safe: DatasetRow = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return safe;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (BLOCKED_KEYS.has(key)) continue;
    Object.defineProperty(safe, key, {
      value: val,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return safe;
}

function textValue(value: unknown) {
  return String(value ?? "").trim();
}

function parseNumber(value: unknown) {
  const normalized = textValue(value).replace(/[₹,$\s]/g, "").replace(/,/g, "").replace(/%$/, "");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseDate(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const text = textValue(value);
  if (!text || /^\d+(\.\d+)?$/.test(text)) return null;
  const parsed = Date.parse(text);
  return Number.isNaN(parsed) ? null : new Date(parsed);
}

function parseBoolean(value: unknown) {
  const text = textValue(value).toLowerCase();
  if (["true", "yes", "y", "1", "churned", "cancelled", "canceled", "inactive", "exited"].includes(text)) return true;
  if (["false", "no", "n", "0", "active", "retained"].includes(text)) return false;
  return null;
}

function semanticMatch(header: string) {
  const normalized = normalizeHeader(header);
  const tokens = normalized.split(" ").filter(Boolean);
  const hasNonMonetaryIndicator =
    tokens.some(token => NON_MONETARY_INDICATORS.has(token)) ||
    /\b(?:idx|index|euribor|cpi)\b/i.test(normalized);

  const exact = (Object.entries(aliases) as Array<[DatasetField, string[]]>).find(([field, values]) => {
    if (hasNonMonetaryIndicator && MONETARY_FIELDS.has(field)) return false;
    return values.includes(normalized);
  });
  if (exact) return { field: exact[0], confidence: "high" as const };

  const partial = (Object.entries(aliases) as Array<[DatasetField, string[]]>).find(([field, values]) => {
    if (hasNonMonetaryIndicator && MONETARY_FIELDS.has(field)) return false;
    return values.some(value => {
      if (value.includes(" ")) {
        return new RegExp(`(?:^| )${escapeRegExp(value)}(?:$| )`).test(normalized);
      }
      if (value.length <= 2) return normalized === value;
      if (tokens.includes(value)) return true;
      return value.length >= 5 && (normalized.startsWith(value) || normalized.endsWith(value));
    });
  });
  return partial ? { field: partial[0], confidence: "medium" as const } : null;
}

export function parseDatasetSpreadsheet(fileName: string, buffer: Buffer) {
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  if (!["csv", "xlsx", "xls", "tsv", "txt", "json"].includes(extension)) {
    throw new Error("Supported formats: .csv, .xlsx, .xls, .tsv, .txt, .json");
  }

  let rows: DatasetRow[] = [];

  if (extension === "json") {
    try {
      const text = buffer.toString("utf-8").replace(/^\uFEFF/, "");
      const parsed = JSON.parse(text);
      const rawRows = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.data) ? parsed.data : Array.isArray(parsed?.rows) ? parsed.rows : [parsed];
      rows = rawRows.map(sanitizeRowObject);
    } catch (e: any) {
      throw new Error(`Invalid JSON dataset format: ${e.message}`);
    }
  } else {
    try {
      const workbook = XLSX.read(buffer, {
        type: "buffer",
        raw: true,
        cellFormula: false,
        cellHTML: false,
        cellNF: false,
        sheetRows: 100_005,
      });
      const firstSheet = workbook.SheetNames[0];
      if (!firstSheet) throw new Error("The uploaded spreadsheet does not contain a worksheet.");
      const rawRows = XLSX.utils.sheet_to_json<DatasetRow>(workbook.Sheets[firstSheet], { defval: "" });
      rows = rawRows.map(sanitizeRowObject);
    } catch (e: any) {
      throw new Error(`Failed to parse spreadsheet: ${e.message || "Invalid file format"}`);
    }
  }

  // Filter out completely blank rows
  rows = rows.filter(row => row && typeof row === "object" && Object.values(row).some(v => textValue(v) !== ""));

  if (!rows.length) throw new Error("The uploaded file does not contain any data rows.");
  
  // Support full enterprise datasets up to 100,000 records
  if (rows.length > 100_000) {
    rows = rows.slice(0, 100_000);
  }

  return rows;
}

export function profileDataset(rows: DatasetRow[]) {
  const headers = Array.from(new Set(rows.flatMap(row => Object.keys(row)))).filter(h => h && h.trim().length > 0);
  const columns: ColumnProfile[] = headers.map(name => {
    const values = rows.map(row => row[name]).filter(value => textValue(value));
    const textValues = values.map(textValue);
    const numericShare = values.length ? values.filter(value => parseNumber(value) !== null).length / values.length : 0;
    const dateShare = values.length ? values.filter(value => parseDate(value) !== null).length / values.length : 0;
    const booleanShare = values.length ? values.filter(value => parseBoolean(value) !== null).length / values.length : 0;
    const suggested = semanticMatch(name);
    const inferredType = numericShare >= 0.8 ? "number" : dateShare >= 0.8 ? "date" : booleanShare >= 0.8 ? "boolean" : "text";
    return {
      name,
      nonEmptyCount: values.length,
      missingRate: rows.length ? (rows.length - values.length) / rows.length : 0,
      uniqueCount: new Set(textValues).size,
      inferredType,
      sampleValues: Array.from(new Set(textValues)).slice(0, 3),
      suggestedField: suggested?.field,
      confidence: suggested?.confidence,
    };
  });
  const mapping = columns.reduce<DatasetMapping>((result, column) => {
    if (column.suggestedField && !result[column.suggestedField]) result[column.suggestedField] = column.name;
    return result;
  }, {});

  // Guaranteed fallback: If customerId was not automatically detected, pick the best candidate
  if (!mapping.customerId && columns.length > 0) {
    const idCandidate = columns.find(c => {
      const norm = normalizeHeader(c.name);
      return /id|code|num|no|key|uuid|ref|phone/i.test(norm);
    }) || columns.find(c => c.uniqueCount === rows.length) || columns[0];
    if (idCandidate) {
      mapping.customerId = idCandidate.name;
    }
  }

  return { rowCount: rows.length, columns, suggestedMapping: mapping, previewRows: rows.slice(0, 8) };
}

function mappedValue(row: DatasetRow, mapping: DatasetMapping, field: DatasetField) {
  const column = mapping[field];
  return column ? row[column] : undefined;
}

export function assessQuality(rows: DatasetRow[], mapping: DatasetMapping): QualityReport {
  const idColumn = mapping.customerId;
  const identifiers = idColumn ? rows.map(row => textValue(row[idColumn])).filter(Boolean) : [];
  const duplicateCustomerIds = idColumn ? identifiers.length - new Set(identifiers).size : null;
  const requiredMappingIssues = idColumn ? [] : ["Map a Customer ID before customer-level intelligence can be calculated."];
  return {
    rowCount: rows.length,
    blankRows: rows.filter(row => Object.values(row).every(value => !textValue(value))).length,
    duplicateCustomerIds,
    requiredMappingIssues,
    columnMissingRates: Object.values(mapping).filter((column): column is string => Boolean(column)).map(column => ({
      column,
      missingRate: rows.length ? rows.filter(row => !textValue(row[column])).length / rows.length : 1,
    })),
  };
}

export function assessDatasetCapability(
  rows: DatasetRow[],
  mapping: DatasetMapping,
  quality: QualityReport
): DatasetCapabilityProfile {
  const has = (field: DatasetField) => Boolean(mapping[field]);
  const idColumn = mapping.customerId;
  const identifiers = idColumn ? rows.map(r => textValue(r[idColumn])).filter(Boolean) : [];
  const uniqueCount = new Set(identifiers).size;
  const customerGrain: "unique_entities" | "event_transactions" | "mixed_duplicates" =
    uniqueCount === rows.length
      ? "unique_entities"
      : identifiers.length > uniqueCount
      ? "event_transactions"
      : "mixed_duplicates";

  const hasDate = Boolean(mapping.date && rows.some(r => parseDate(r[mapping.date!]) !== null));
  const hasFinancialField = Boolean(mapping.revenue || mapping.totalCharges || mapping.monthlyCharges);
  const financialSemantics: "recorded_charges" | "recurring_charges" | "cumulative_charges" | "unverified" =
    mapping.totalCharges
      ? "recorded_charges"
      : mapping.monthlyCharges
      ? "recurring_charges"
      : mapping.revenue
      ? "recorded_charges"
      : "unverified";

  // Strict: Chronological events require Customer ID, valid date, AND distinct events per customer
  const hasChronologicalEvents = Boolean(
    has("customerId") &&
    hasDate &&
    (has("lifecycleStage") || has("activity") || has("orderId")) &&
    customerGrain === "event_transactions"
  );

  // Strict: source risk score is raw unless explicitly verified
  const hasSourceRiskScore = Boolean(mapping.riskScore && rows.some(r => parseNumber(r[mapping.riskScore!]) !== null));

  // Predictive target valid: binary target with >= 100 rows and >= 2 operational predictors
  const operationalFields = ["segment", "contract", "internetService", "paymentMethod", "tenure", "monthlyCharges", "totalCharges", "revenue"].filter(f => has(f as DatasetField));
  const hasObservedChurn = Boolean(mapping.churned && rows.some(r => parseBoolean(r[mapping.churned!]) !== null));
  const isPredictiveTargetValid = hasObservedChurn && rows.length >= 100 && operationalFields.length >= 2;

  return {
    hasCustomerIdentity: Boolean(idColumn && quality.requiredMappingIssues.length === 0),
    customerGrain,
    hasObservedChurn,
    hasDate,
    hasChronologicalEvents,
    hasFinancialField,
    financialSemantics,
    currency: null, // Unverified until user-configured or confirmed
    hasSourceRiskScore,
    sourceRiskScoreVerified: false, // Rule: never assume verified without explicit contract
    isPredictiveTargetValid,
    observationCount: rows.length,
    isModelReady: false, // Rule: Model is NOT TRAINED until an evaluation artifact is registered
    isJourneyReady: hasChronologicalEvents,
    isFinancialAnalysisReady: hasFinancialField,
  };
}

export function assessReadiness(rows: DatasetRow[], mapping: DatasetMapping, quality: QualityReport): ReadinessReport {
  const cap = assessDatasetCapability(rows, mapping, quality);
  const has = (field: DatasetField) => Boolean(mapping[field]);
  const operationalFields = ["segment", "contract", "internetService", "paymentMethod", "tenure", "monthlyCharges", "totalCharges", "revenue"].filter(field => has(field as DatasetField));

  const readiness = {
    customerProfiles: cap.hasCustomerIdentity
      ? { status: "ready", reason: "A customer identifier is mapped.", requiredFields: ["customerId"] }
      : { status: "unavailable", reason: "Map a Customer ID to calculate customer-level intelligence.", requiredFields: ["customerId"] },
    revenue: cap.isFinancialAnalysisReady
      ? { status: "ready", reason: `Customer ID and ${cap.financialSemantics.replace("_", " ")} field are mapped.`, requiredFields: ["customerId"] }
      : { status: "unavailable", reason: "This dataset has no validated revenue field. Map Revenue, Total Charges, or Monthly Charges to calculate customer value.", requiredFields: ["customerId", "revenue"] },
    segments: cap.hasCustomerIdentity && operationalFields.length > 0
      ? { status: "ready", reason: `Groups can be calculated from mapped operational dimensions (${operationalFields.join(", ")}).`, requiredFields: ["customerId"] }
      : { status: "limited", reason: "This dataset has no validated grouping dimension. Map Segment, Contract, Internet Service, Payment Method, or Lifecycle Stage.", requiredFields: ["customerId", "segment"] },
    journeys: cap.isJourneyReady
      ? { status: "ready", reason: "Chronological customer events or stages are mapped.", requiredFields: ["customerId", "date"] }
      : { status: "unavailable", reason: "Lifecycle Journey Unavailable: No chronological customer event history was detected. Required evidence: Customer ID, valid timestamp, and sequential event/stage records.", requiredFields: ["customerId", "date", "activity"] },
    observedChurn: cap.hasObservedChurn
      ? { status: "ready", reason: "A historical churn outcome field is mapped.", requiredFields: ["customerId", "churned"] }
      : { status: "unavailable", reason: "Map an observed churn or cancellation field to calculate historical churn.", requiredFields: ["customerId", "churned"] },
    predictions: cap.isPredictiveTargetValid
      ? { status: "limited", reason: "MODEL REQUIRED: Churn target and predictors exist, but no model has been trained or evaluated on holdout data.", requiredFields: ["customerId", "churned"] }
      : { status: "unavailable", reason: "Prediction requires a churn target, sufficient observations, and at least two usable predictor fields.", requiredFields: ["customerId", "churned"] },
    risk: cap.hasSourceRiskScore
      ? { status: "ready", reason: "Source score present (definition unverified). Raw values displayed as SOURCE-provided evidence only.", requiredFields: ["customerId", "riskScore"] }
      : { status: "unavailable", reason: "This dataset has no validated source risk-score field. A trained model is also not configured, so source score bands remain unavailable.", requiredFields: ["customerId", "riskScore"] },
    alerts: cap.hasDate && (cap.hasFinancialField || cap.hasObservedChurn)
      ? { status: "limited", reason: "Period-over-period detection can be configured from the mapped date and measure fields.", requiredFields: ["customerId", "date"] }
      : { status: "unavailable", reason: "Alerts require dated observations plus a measurable event, revenue, or churn field.", requiredFields: ["customerId", "date"] },
  };
  return Object.fromEntries(Object.entries(readiness).map(([name, item]) => [name, { ...item, evidenceStatus: item.status === "ready" ? "AVAILABLE" : item.status === "limited" ? "PARTIALLY AVAILABLE" : "UNAVAILABLE" }])) as ReadinessReport;
}

export function deriveCustomers(rows: DatasetRow[], mapping: DatasetMapping) {
  if (!mapping.customerId) throw new Error("Map a Customer ID before confirming the dataset.");
  const grouped = new Map<string, { profile: DerivedCustomer; orderIds: Set<string>; riskValues: number[] }>();
  rows.forEach(row => {
    const rawExternalId = textValue(mappedValue(row, mapping, "customerId"));
    const externalId = rawExternalId || "UNIDENTIFIED";
    const date = parseDate(mappedValue(row, mapping, "date"));
    let revenue = parseNumber(mappedValue(row, mapping, "revenue") ?? mappedValue(row, mapping, "totalCharges") ?? mappedValue(row, mapping, "monthlyCharges"));
    if (
      revenue !== null &&
      mapping.revenue &&
      /^(unit )?price$/i.test(normalizeHeader(mapping.revenue)) &&
      (!mapping.totalCharges || mapping.totalCharges === mapping.revenue)
    ) {
      const qtyCol = Object.keys(row).find(k => /^(quantity|qty|units?)$/i.test(normalizeHeader(k)));
      const qty = qtyCol ? parseNumber(row[qtyCol]) : null;
      if (qty !== null) {
        revenue = Math.round(revenue * qty * 100) / 100;
      }
    }
    const riskScore = parseNumber(mappedValue(row, mapping, "riskScore"));
    const current = grouped.get(externalId) ?? {
      profile: {
        externalId,
        name: textValue(mappedValue(row, mapping, "name")) || null,
        email: textValue(mappedValue(row, mapping, "email")) || null,
        segment: textValue(mappedValue(row, mapping, "segment") ?? mappedValue(row, mapping, "contract") ?? mappedValue(row, mapping, "internetService") ?? mappedValue(row, mapping, "paymentMethod")) || null,
        region: textValue(mappedValue(row, mapping, "region")) || null,
        lifecycleStage: textValue(mappedValue(row, mapping, "lifecycleStage")) || null,
        churned: parseBoolean(mappedValue(row, mapping, "churned")) === null ? null : String(parseBoolean(mappedValue(row, mapping, "churned"))),
        riskScore: null,
        revenue: null,
        orderCount: 0,
        firstObservedAt: date,
        lastObservedAt: date,
        primarySignal: textValue(mappedValue(row, mapping, "primarySignal")) || null,
        sourceRecordCount: 0,
      },
      orderIds: new Set<string>(),
      riskValues: [],
    };
    current.profile.sourceRecordCount += 1;
    current.profile.name ||= textValue(mappedValue(row, mapping, "name")) || null;
    current.profile.email ||= textValue(mappedValue(row, mapping, "email")) || null;
    current.profile.segment ||= textValue(mappedValue(row, mapping, "segment") ?? mappedValue(row, mapping, "contract") ?? mappedValue(row, mapping, "internetService") ?? mappedValue(row, mapping, "paymentMethod")) || null;
    current.profile.region ||= textValue(mappedValue(row, mapping, "region")) || null;
    current.profile.lifecycleStage ||= textValue(mappedValue(row, mapping, "lifecycleStage")) || null;
    current.profile.primarySignal ||= textValue(mappedValue(row, mapping, "primarySignal")) || null;
    if (revenue !== null) current.profile.revenue = (current.profile.revenue ?? 0) + revenue;
    if (riskScore !== null && riskScore >= 0 && riskScore <= 100) current.riskValues.push(riskScore <= 1 ? riskScore * 100 : riskScore);
    if (date && (!current.profile.firstObservedAt || date < current.profile.firstObservedAt)) current.profile.firstObservedAt = date;
    if (date && (!current.profile.lastObservedAt || date > current.profile.lastObservedAt)) current.profile.lastObservedAt = date;
    const orderId = textValue(mappedValue(row, mapping, "orderId"));
    if (orderId) current.orderIds.add(orderId);
    grouped.set(externalId, current);
  });
  return Array.from(grouped.values()).map(({ profile, orderIds, riskValues }) => ({ ...profile, orderCount: orderIds.size, riskScore: riskValues.length ? riskValues.reduce((sum, value) => sum + value, 0) / riskValues.length : null }));
}
