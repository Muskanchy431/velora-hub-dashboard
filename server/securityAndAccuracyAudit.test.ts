import fs from "fs";
import zlib from "zlib";
import * as XLSX from "xlsx";
import { describe, it, expect, afterEach } from "vitest";
import { appRouter } from "./routers";
import { parseDatasetSpreadsheet, profileDataset, deriveCustomers } from "./datasetPipeline";
import { parseCustomerSpreadsheet } from "./customerImport";
import { removeActiveDataset } from "./db";

function makeCaller(openId: string) {
  return appRouter.createCaller({
    req: { headers: {} } as any,
    res: {} as any,
    user: {
      id: openId === "user-alpha" ? 101 : 202,
      openId,
      name: openId,
      email: `${openId}@example.com`,
      loginMethod: "test",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
  });
}

describe("Production Release Security & Analytical Accuracy Audit", () => {
  afterEach(async () => {
    await removeActiveDataset("user-alpha");
    await removeActiveDataset("user-beta");
  });

  it("1. Reconciles IBM Telco ground-truth metrics to the exact source CSV", async () => {
    const caller = makeCaller("user-alpha");
    const loaded = await caller.dataset.loadSample({ sampleId: "telco" });
    expect(loaded.rowCount).toBe(7043);
    expect(loaded.customerCount).toBe(7043);

    const view = await caller.intelligence.activeAnalytics();
    const analytics = view!.analytics;
    expect(analytics.totalCustomers).toBe(7043);
    expect(analytics.churnedCustomers).toBe(1869);
    expect(analytics.churnRate).toBeCloseTo(26.54, 2);
    expect(analytics.monthlyRecurringRevenue).toBeCloseTo(456116.6, 1);
    expect(analytics.averageMrrPerCustomer).toBeCloseTo(64.76, 2);
    expect(analytics.totalRevenue).toBeCloseTo(16056168.7, 1);

    const mtm = analytics.segments.find((s: any) => s.name === "Month-to-month");
    expect(mtm).toBeDefined();
    expect(mtm.customers).toBe(3875);
    expect(mtm.churnedCustomers).toBe(1655);
    expect(mtm.churnRate).toBeCloseTo(42.71, 2);
  });

  it("2. Refuses false monetary semantic match on cons.price.idx in UCI Bank Marketing", async () => {
    const buf = fs.readFileSync("./data/sample_cache/bank-additional-full.csv");
    const rows = parseDatasetSpreadsheet("bank-additional-full.csv", buf);
    const profile = profileDataset(rows);
    expect(profile.suggestedMapping.revenue).toBeUndefined();
    expect(profile.suggestedMapping.monthlyCharges).toBeUndefined();
    expect(profile.suggestedMapping.totalCharges).toBeUndefined();

    const caller = makeCaller("user-alpha");
    await caller.dataset.loadSample({ sampleId: "bank" });
    const view = await caller.intelligence.activeAnalytics();
    expect(view!.analytics.totalCustomers).toBe(41188);
    expect(view!.analytics.totalRevenue).toBeNull();
    expect(view!.analytics.monthlyRecurringRevenue).toBeNull();
    expect(view!.analytics.annualizedRecurringRevenue).toBeNull();
    expect(view!.analytics.churnRate).toBeNull();
  });

  it("3. Uses real line-item revenue without fabricating MRR or 13,896 synthetic guest IDs on Online Retail II", async () => {
    const caller = makeCaller("user-alpha");
    const loaded = await caller.dataset.loadSample({ sampleId: "retail" });
    expect(loaded.rowCount).toBe(49999);
    // 1,112 distinct Customer IDs + 1 collapsed UNIDENTIFIED bucket = 1,113
    expect(loaded.customerCount).toBe(1113);

    const view = await caller.intelligence.activeAnalytics();
    expect(view!.analytics.monthlyRecurringRevenue).toBeNull();
    expect(view!.analytics.annualizedRecurringRevenue).toBeNull();
    expect(view!.analytics.totalRevenue).toBeCloseTo(969938.05, 1);
  });

  it("4. Blocks cross-user IDOR across actions, alerts, and customer directory", async () => {
    const alpha = makeCaller("user-alpha");
    const beta = makeCaller("user-beta");

    await alpha.dataset.loadSample({ sampleId: "telco" });
    const staged = await alpha.action.stageFromFinding({ cohort: "Month-to-month" });
    const alphaAlerts = await alpha.alert.list();
    expect(alphaAlerts.length).toBeGreaterThan(0);

    // Beta has no active dataset and must never read/mutate Alpha's actions, alerts, or customer profiles
    await expect(beta.action.get({ actionId: staged.id })).rejects.toThrow(/Forbidden/i);
    await expect(beta.action.getQueue({ actionId: staged.id })).rejects.toThrow(/Forbidden/i);
    await expect(beta.action.updateDetails({ actionId: staged.id, updates: { owner: "Attacker" } })).rejects.toThrow(/Forbidden/i);
    await expect(beta.action.delete({ actionId: staged.id })).rejects.toThrow(/Forbidden/i);
    await expect(beta.alert.updateStatus({ alertId: alphaAlerts[0].alertId, status: "RESOLVED" })).rejects.toThrow(/Forbidden/i);

    const betaDir = await beta.intelligence.customerDirectory({ limit: 50 });
    expect(betaDir).toEqual([]);
  });

  it("5. Rejects gzip decompression bombs, invalid file types, and strips prototype pollution keys", async () => {
    const alpha = makeCaller("user-alpha");

    // 105 MB zero buffer compresses cleanly into a tiny gzip bomb (< 150 KB)
    const oversizedBuf = Buffer.alloc(105_000_000, 65);
    const compressed = zlib.gzipSync(oversizedBuf);
    expect(compressed.length).toBeLessThan(1_000_000);

    await expect(
      alpha.dataset.preview({
        fileName: "bomb.csv",
        payloadBase64: compressed.toString("base64"),
        payloadEncoding: "gzip-base64",
      })
    ).rejects.toThrow();

    await expect(
      alpha.dataset.preview({
        fileName: "payload.exe",
        payloadBase64: Buffer.from("MZ", "utf-8").toString("base64"),
        payloadEncoding: "base64",
      })
    ).rejects.toThrow();

    // Prototype pollution key sanitization in JSON ingestion
    const maliciousJson = '[{"Customer_ID":"C-1","Segment":"SMB","__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"bad":2}}]';
    const parsedRows = parseDatasetSpreadsheet("evil.json", Buffer.from(maliciousJson, "utf-8"));
    expect(parsedRows).toHaveLength(1);
    expect(Object.prototype.hasOwnProperty.call(parsedRows[0], "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsedRows[0], "constructor")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsedRows[0], "prototype")).toBe(false);
    expect(({} as any).polluted).toBeUndefined();

    const derived = deriveCustomers(parsedRows, { customerId: "Customer_ID", segment: "Segment" });
    expect(derived[0].externalId).toBe("C-1");
  });

  it("6. Enforces XLSX/XLS magic signatures, parses quoted CSV without XLSX, and strips __proto__ Excel headers", () => {
    // Disguised XML/XLML smuggled with .xlsx or .xls extension must be blocked before XLSX.read
    const smuggledXml = Buffer.from('<?xml version="1.0"?><Workbook><Worksheet ss:Name="Sheet1"/></Workbook>', "utf-8");
    expect(() => parseDatasetSpreadsheet("smuggled.xlsx", smuggledXml)).toThrow(/signature|OpenXML/i);
    expect(() => parseDatasetSpreadsheet("smuggled.xls", smuggledXml)).toThrow(/signature|Excel 97-2003/i);
    expect(() => parseCustomerSpreadsheet("smuggled.xlsx", smuggledXml)).toThrow(/signature|OpenXML/i);

    // Genuine OpenXML .xlsx with malicious __proto__ / constructor header must parse safely via array-mode
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ["Customer ID", "Name", "Segment", "Risk Score", "__proto__", "constructor"],
      ["C-77", "Nina Patel", "Enterprise", 85, "evil", "bad"],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "Customers");
    const xlsxBuf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    const parsedDatasetRows = parseDatasetSpreadsheet("customers.xlsx", xlsxBuf);
    expect(parsedDatasetRows).toHaveLength(1);
    expect(parsedDatasetRows[0]["Customer ID"]).toBe("C-77");
    expect(Object.prototype.hasOwnProperty.call(parsedDatasetRows[0], "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsedDatasetRows[0], "constructor")).toBe(false);
    expect(({} as any).polluted).toBeUndefined();

    const importedCustomers = parseCustomerSpreadsheet("customers.xlsx", xlsxBuf);
    expect(importedCustomers).toHaveLength(1);
    expect(importedCustomers[0]).toMatchObject({ externalId: "C-77", name: "Nina Patel", segment: "Enterprise", riskScore: 85 });

    // RFC-4180 delimited text with quoted commas & escaped quotes
    const quotedCsv = Buffer.from('customer_id,name,segment\r\n"C-88","Doe, ""Jane""",Enterprise\r\n', "utf-8");
    const csvRows = parseDatasetSpreadsheet("quoted.csv", quotedCsv);
    expect(csvRows).toEqual([{ customer_id: "C-88", name: 'Doe, "Jane"', segment: "Enterprise" }]);
  });
});
