import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appRouter } from "../server/routers.ts";

const sourcePath = "/home/ubuntu/Downloads/IBM-Telco-Customer-Churn.csv";
const ownerOpenId = process.env.OWNER_OPEN_ID;

if (!ownerOpenId) throw new Error("OWNER_OPEN_ID is required to validate the active user dataset path.");

const source = readFileSync(sourcePath, "utf8");
const lines = source.trimEnd().split(/\r?\n/);
const header = lines[0];
const fullCsv = `${lines.join("\n")}\n`;
const subsetCsv = `${[header, ...lines.slice(1, 401)].join("\n")}\n`;
const sourceCustomerIds = new Set(lines.slice(1).map(line => line.split(",")[0]));
const subsetCustomerIds = new Set(lines.slice(1, 401).map(line => line.split(",")[0]));
const mapping = {
  customerId: "customerID",
  totalCharges: "TotalCharges",
  churned: "Churn",
  contract: "Contract",
  tenure: "tenure",
};

const context = {
  user: { id: 1, openId: ownerOpenId, name: "Real-mode validator", email: null, loginMethod: "validation", role: "admin", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
  req: {},
  res: {},
};
const caller = appRouter.createCaller(context);

function payload(csv) {
  return Buffer.from(csv).toString("base64");
}

async function confirm(name, csv) {
  return caller.dataset.confirm({ fileName: name, contentType: "text/csv", payloadBase64: payload(csv), mapping });
}

const profile = await caller.dataset.preview({ fileName: "IBM-Telco-Customer-Churn.csv", payloadBase64: payload(fullCsv) });
assert.equal(profile.rowCount, 7043, "The real CSV should profile all 7,043 customer rows.");
assert.ok(profile.columns.some(column => column.name === "customerID"), "Schema detection did not retain customerID.");
assert.equal(profile.suggestedMapping.customerId, "customerID", "Semantic mapping did not identify customerID.");
assert.equal(profile.suggestedMapping.totalCharges, "TotalCharges", "Semantic mapping did not identify TotalCharges.");
assert.equal(profile.suggestedMapping.contract, "Contract", "Semantic mapping did not identify Contract.");
assert.equal(profile.suggestedMapping.tenure, "tenure", "Semantic mapping did not identify tenure.");
assert.equal(profile.suggestedMapping.lifecycleStage, undefined, "Contract or tenure must not be mapped to Lifecycle Stage.");

await confirm("IBM-Telco-Customer-Churn-full.csv", fullCsv);
const fullAnalytics = await caller.intelligence.activeAnalytics();
const fullDirectory = await caller.intelligence.activeCustomerDirectory({ limit: 25 });
assert.equal(fullAnalytics?.analytics.totalCustomers, 7043, "Overview analytics are not based on the full uploaded dataset.");
assert.equal(fullDirectory.datasetId, fullAnalytics?.dataset.id, "Customer 360 does not read the active analytics dataset.");
assert.ok(fullDirectory.customers.length > 0 && fullDirectory.customers.every(customer => sourceCustomerIds.has(customer.externalId)), "Customer 360 does not show only real source records.");
assert.ok(fullAnalytics?.analytics.segments.length, "Segments were not calculated from the real source field.");
assert.equal(fullAnalytics?.analytics.journey.status, "unavailable", "Journey analysis should be unavailable without a mapped date field.");
assert.deepEqual(fullAnalytics?.analytics.alerts, [], "Alerts must not be fabricated from the single snapshot.");
assert.deepEqual(fullAnalytics?.analytics.recommendations, [], "Recommendations must not be fabricated from the single snapshot.");

await confirm("IBM-Telco-Customer-Churn-400-records.csv", subsetCsv);
const subsetAnalytics = await caller.intelligence.activeAnalytics();
const subsetDirectory = await caller.intelligence.activeCustomerDirectory({ limit: 25 });
assert.equal(subsetAnalytics?.analytics.totalCustomers, 400, "Removing real source rows did not change active metrics.");
assert.equal(subsetDirectory.datasetId, subsetAnalytics?.dataset.id, "Customer 360 did not switch with the active dataset.");
assert.notEqual(subsetAnalytics?.analytics.totalRevenue, fullAnalytics?.analytics.totalRevenue, "Revenue remained static after source rows were removed.");
assert.ok(subsetDirectory.customers.every(customer => subsetCustomerIds.has(customer.externalId)), "Customer 360 retained records that were removed from the replacement source dataset.");
assert.notDeepEqual(subsetDirectory.customers.map(customer => customer.externalId), fullDirectory.customers.map(customer => customer.externalId), "Customer 360 rows did not change after active-dataset replacement.");

await confirm("IBM-Telco-Customer-Churn-full-restored.csv", fullCsv);
const restoredAnalytics = await caller.intelligence.activeAnalytics();
assert.equal(restoredAnalytics?.analytics.totalCustomers, 7043, "The original real dataset was not restored as active.");

console.log(JSON.stringify({
  sourceRows: profile.rowCount,
  mappedCustomerId: profile.suggestedMapping.customerId,
  fullDatasetId: fullAnalytics?.dataset.id,
  subsetDatasetId: subsetAnalytics?.dataset.id,
  restoredDatasetId: restoredAnalytics?.dataset.id,
  fullCustomerCount: fullAnalytics?.analytics.totalCustomers,
  subsetCustomerCount: subsetAnalytics?.analytics.totalCustomers,
  fullRevenue: fullAnalytics?.analytics.totalRevenue,
  subsetRevenue: subsetAnalytics?.analytics.totalRevenue,
  realCustomerExample: fullDirectory.customers[0]?.externalId,
  fullDirectoryExample: fullDirectory.customers[0]?.externalId,
  subsetDirectoryExample: subsetDirectory.customers[0]?.externalId,
  segmentCount: fullAnalytics?.analytics.segments.length,
  journeyStatus: fullAnalytics?.analytics.journey.status,
  sourceRiskBands: fullAnalytics?.analytics.riskBands.length,
  alerts: fullAnalytics?.analytics.alerts.length,
  recommendations: fullAnalytics?.analytics.recommendations.length,
}, null, 2));

process.exit(0);
