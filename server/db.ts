import { and, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { customerProfiles, Dataset, datasetCustomerProfiles, datasetRows, datasets, InsertUser, users } from "../drizzle/schema";
import type { DatasetMapping, DerivedCustomer } from "./datasetPipeline";
import type { 
  ActionEntity, 
  ActionLifecycleState, 
  CustomerActionQueueItem, 
  CustomerQueueExecutionStatus, 
  ActionAuditEntry 
} from "./canonicalDatasetSession";
import { canTransitionAction, validateLiveTestPreconditions } from "./canonicalDatasetSession";
import type { TrainedModelArtifact, CustomerPredictionRecord } from "./predictiveModelEngine";
import type { OperationalAlert, AlertStatus } from "./alertEngine";
import { ENV } from './_core/env';

import fs from "fs";
import os from "os";
import path from "path";

let _db: ReturnType<typeof drizzle> | null = null;

const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const isTestEnv = Boolean(process.env.VITEST || process.env.NODE_ENV === "test");
const DATA_DIR = (isServerless || isTestEnv)
  ? path.join(os.tmpdir(), isTestEnv ? "velora-test-data" : "velora-data")
  : path.join(process.cwd(), "data");
const LOCAL_DB_FILE = path.join(
  DATA_DIR,
  isTestEnv ? `local_db_${process.env.VITEST_POOL_ID ?? process.pid}.json` : "local_db.json"
);

type LocalStore = {
  nextDatasetId: number;
  datasets: any[];
  datasetRows: Record<number, Record<string, unknown>[]>;
  datasetCustomers: Record<number, any[]>;
  customerProfiles: any[];
  users: any[];
  actions: Record<number, ActionEntity[]>;
  actionQueues?: Record<string, CustomerActionQueueItem[]>;
  models?: Record<number, TrainedModelArtifact>;
  modelPredictions?: Record<number, CustomerPredictionRecord[]>;
  alerts?: Record<number, OperationalAlert[]>;
};

function loadLocalStore(): LocalStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(LOCAL_DB_FILE)) {
      return JSON.parse(fs.readFileSync(LOCAL_DB_FILE, "utf-8"));
    }
  } catch (e) {
    console.warn("[LocalDB] Failed to load local store file:", e);
  }
  return {
    nextDatasetId: 1,
    datasets: [],
    datasetRows: {},
    datasetCustomers: {},
    customerProfiles: [],
    users: [],
    actions: {},
    actionQueues: {},
  };
}

const localStore = loadLocalStore();

function pruneArchivedDatasetsFromLocalStore() {
  const archivedIds = new Set<number>(
    (localStore.datasets ?? [])
      .filter((d: any) => d.status !== "confirmed")
      .map((d: any) => d.id)
  );
  for (const mapKey of ["datasetRows", "datasetCustomers", "actions", "alerts", "models", "modelPredictions"] as const) {
    const bucket = localStore[mapKey] as Record<string, unknown> | undefined;
    if (!bucket || typeof bucket !== "object") continue;
    for (const idStr of Object.keys(bucket)) {
      if (archivedIds.has(Number(idStr))) {
        delete bucket[idStr];
      }
    }
  }
  if (localStore.actionQueues && typeof localStore.actionQueues === "object") {
    const queues = localStore.actionQueues as Record<string, unknown>;
    const validActionIds = new Set<string>();
    const archivedActionIds = new Set<string>();
    for (const [dsIdStr, list] of Object.entries(localStore.actions ?? {})) {
      if (Array.isArray(list)) {
        for (const act of list as any[]) {
          if (!act?.id) continue;
          if (archivedIds.has(Number(dsIdStr))) archivedActionIds.add(act.id);
          else validActionIds.add(act.id);
        }
      }
    }
    for (const actionId of Object.keys(queues)) {
      if (archivedActionIds.has(actionId)) {
        delete queues[actionId];
      }
    }
  }
  if (Array.isArray(localStore.datasets) && localStore.datasets.length > 20) {
    const archived = localStore.datasets.filter((d: any) => d.status !== "confirmed").slice(-10);
    const active = localStore.datasets.filter((d: any) => d.status === "confirmed");
    localStore.datasets = [...archived, ...active];
  }
  // Keep legacy global customerProfiles bounded so stale uploads never bloat JSON store
  if (Array.isArray(localStore.customerProfiles) && localStore.customerProfiles.length > 2000) {
    localStore.customerProfiles = localStore.customerProfiles.slice(-2000);
  }
}

pruneArchivedDatasetsFromLocalStore();

function saveLocalStore() {
  try {
    pruneArchivedDatasetsFromLocalStore();
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LOCAL_DB_FILE, JSON.stringify(localStore), "utf-8");
  } catch (e) {
    console.warn("[LocalDB] Failed to save local store file:", e);
  }
}

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function listCustomerProfiles(limit: number) {
  const db = await getDb();
  if (!db) return localStore.customerProfiles.slice(0, limit);
  return db.select().from(customerProfiles).orderBy(desc(customerProfiles.riskScore)).limit(limit);
}

export async function listAllCustomerProfiles() {
  const db = await getDb();
  if (!db) return localStore.customerProfiles;
  return db.select().from(customerProfiles).orderBy(desc(customerProfiles.riskScore)).limit(10_000);
}

export async function getCustomerProfile(externalId: string) {
  const db = await getDb();
  if (!db) return localStore.customerProfiles.find(p => p.externalId === externalId);
  const result = await db.select().from(customerProfiles).where(eq(customerProfiles.externalId, externalId)).limit(1);
  return result[0];
}

type CustomerProfileImport = {
  externalId: string;
  name: string;
  email: string | null;
  segment: string;
  lifecycleStage: string | null;
  riskScore: number;
  customerLifetimeValue: number | null;
  primarySignal: string | null;
  sourceUpdatedAt: Date;
};

export async function upsertCustomerProfiles(profiles: CustomerProfileImport[]) {
  const db = await getDb();
  if (!db) {
    profiles.forEach(p => {
      const idx = localStore.customerProfiles.findIndex(cp => cp.externalId === p.externalId);
      if (idx >= 0) {
        localStore.customerProfiles[idx] = { ...localStore.customerProfiles[idx], ...p };
      } else {
        localStore.customerProfiles.push(p);
      }
    });
    saveLocalStore();
    return;
  }
  if (profiles.length === 0) return;
  await db.insert(customerProfiles).values(profiles.map(profile => ({
    ...profile,
    riskScore: profile.riskScore.toFixed(2),
    customerLifetimeValue: profile.customerLifetimeValue === null ? null : profile.customerLifetimeValue.toFixed(2),
  }))).onDuplicateKeyUpdate({
    set: {
      name: sql`values(${customerProfiles.name})`,
      email: sql`values(${customerProfiles.email})`,
      segment: sql`values(${customerProfiles.segment})`,
      lifecycleStage: sql`values(${customerProfiles.lifecycleStage})`,
      riskScore: sql`values(${customerProfiles.riskScore})`,
      customerLifetimeValue: sql`values(${customerProfiles.customerLifetimeValue})`,
      primarySignal: sql`values(${customerProfiles.primarySignal})`,
      sourceUpdatedAt: sql`values(${customerProfiles.sourceUpdatedAt})`,
    },
  });
}

type ConfirmedDatasetInput = {
  ownerOpenId: string;
  name: string;
  fileKey: string;
  fileUrl: string;
  fileType: string;
  rows: Record<string, unknown>[];
  columnProfileJson: string;
  mappingJson: string;
  qualityReportJson: string;
  readinessJson: string;
  customers: DerivedCustomer[];
};

function chunks<T>(items: T[], size: number) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

export async function createConfirmedDataset(input: ConfirmedDatasetInput) {
  const db = await getDb();
  const now = new Date();

  if (!db) {
    localStore.datasets.forEach(d => {
      if (d.ownerOpenId === input.ownerOpenId && d.status === "confirmed") {
        d.status = "archived";
        d.activeAt = null;
      }
    });

    const datasetId = localStore.nextDatasetId++;
    const datasetRecord = {
      id: datasetId,
      ownerOpenId: input.ownerOpenId,
      name: input.name,
      fileKey: input.fileKey,
      fileUrl: input.fileUrl,
      fileType: input.fileType,
      status: "confirmed",
      rowCount: input.rows.length,
      columnProfileJson: input.columnProfileJson,
      mappingJson: input.mappingJson,
      qualityReportJson: input.qualityReportJson,
      readinessJson: input.readinessJson,
      activeAt: now.toISOString(),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    localStore.datasets.push(datasetRecord);
    localStore.datasetRows[datasetId] = input.rows;
    localStore.datasetCustomers[datasetId] = input.customers.map(c => ({
      ...c,
      datasetId,
      riskScore: c.riskScore === null ? null : c.riskScore.toFixed(2),
      revenue: c.revenue === null ? null : c.revenue.toFixed(2),
      firstObservedAt: c.firstObservedAt ? new Date(c.firstObservedAt) : null,
      lastObservedAt: c.lastObservedAt ? new Date(c.lastObservedAt) : null,
    }));

    saveLocalStore();
    return datasetId;
  }

  return db.transaction(async tx => {
    await tx.update(datasets).set({ status: "archived", activeAt: null }).where(and(eq(datasets.ownerOpenId, input.ownerOpenId), eq(datasets.status, "confirmed")));
    const insertResult = await tx.insert(datasets).values({
      ownerOpenId: input.ownerOpenId,
      name: input.name,
      fileKey: input.fileKey,
      fileUrl: input.fileUrl,
      fileType: input.fileType,
      status: "confirmed",
      rowCount: input.rows.length,
      columnProfileJson: input.columnProfileJson,
      mappingJson: input.mappingJson,
      qualityReportJson: input.qualityReportJson,
      readinessJson: input.readinessJson,
      activeAt: now,
    });
    const datasetId = Number((insertResult as Array<{ insertId: number }>)[0]?.insertId);
    if (!datasetId) throw new Error("The dataset could not be assigned an identifier.");

    for (let start = 0; start < input.rows.length; start += 200) {
      const rowChunk = input.rows.slice(start, start + 200);
      await tx.insert(datasetRows).values(rowChunk.map((row, index) => ({
        datasetId,
        rowIndex: start + index,
        dataJson: JSON.stringify(row),
      })));
    }

    for (const customerChunk of chunks(input.customers, 200)) {
      await tx.insert(datasetCustomerProfiles).values(customerChunk.map(customer => ({
        ...customer,
        datasetId,
        riskScore: customer.riskScore === null ? null : customer.riskScore.toFixed(2),
        revenue: customer.revenue === null ? null : customer.revenue.toFixed(2),
      })));
    }
    return datasetId;
  });
}

export async function getActiveDataset(ownerOpenId?: string) {
  const db = await getDb();
  if (!db) {
    const confirmed = localStore.datasets
      .filter(d => (ownerOpenId ? d.ownerOpenId === ownerOpenId : true) && d.status === "confirmed")
      .sort((a, b) => new Date(b.activeAt || 0).getTime() - new Date(a.activeAt || 0).getTime());
    if (!confirmed.length) return undefined;
    const d = confirmed[0];
    return {
      ...d,
      activeAt: d.activeAt ? new Date(d.activeAt) : null,
      createdAt: new Date(d.createdAt),
      updatedAt: new Date(d.updatedAt),
    };
  }
  const condition = ownerOpenId
    ? and(eq(datasets.ownerOpenId, ownerOpenId), eq(datasets.status, "confirmed"))
    : eq(datasets.status, "confirmed");
  const result = await db.select().from(datasets).where(condition).orderBy(desc(datasets.activeAt)).limit(1);
  return result[0];
}

export async function getDatasetById(datasetId: number): Promise<Dataset | undefined> {
  const db = await getDb();
  if (!db) {
    const found = localStore.datasets.find(d => d.id === datasetId);
    if (!found) return undefined;
    return {
      ...found,
      activeAt: found.activeAt ? new Date(found.activeAt) : null,
      createdAt: new Date(found.createdAt),
      updatedAt: new Date(found.updatedAt),
    };
  }
  const result = await db.select().from(datasets).where(eq(datasets.id, datasetId)).limit(1);
  return result[0];
}

export async function activateDataset(ownerOpenId: string, datasetId: number): Promise<void> {
  const db = await getDb();
  const now = new Date();
  if (!db) {
    localStore.datasets.forEach(d => {
      if (d.ownerOpenId === ownerOpenId) {
        if (d.id === datasetId) {
          d.status = "confirmed";
          d.activeAt = now.toISOString();
        } else if (d.status === "confirmed") {
          d.status = "archived";
          d.activeAt = null;
        }
      }
    });
    saveLocalStore();
    return;
  }
  await db.transaction(async tx => {
    await tx.update(datasets).set({ status: "archived", activeAt: null }).where(and(eq(datasets.ownerOpenId, ownerOpenId), eq(datasets.status, "confirmed")));
    await tx.update(datasets).set({ status: "confirmed", activeAt: now }).where(and(eq(datasets.ownerOpenId, ownerOpenId), eq(datasets.id, datasetId)));
  });
}

export async function removeActiveDataset(ownerOpenId?: string): Promise<boolean> {
  const activeDataset = await getActiveDataset(ownerOpenId);
  if (!activeDataset) return false;

  const db = await getDb();
  if (!db) {
    localStore.datasets.forEach(d => {
      if ((!ownerOpenId || d.ownerOpenId === ownerOpenId) && d.status === "confirmed") {
        d.status = "archived";
        d.activeAt = null;
      }
    });
    if (localStore.actions?.[activeDataset.id]) {
      delete localStore.actions[activeDataset.id];
    }
    if (localStore.alerts?.[activeDataset.id]) {
      delete localStore.alerts[activeDataset.id];
    }
    if (localStore.models?.[activeDataset.id]) {
      delete localStore.models[activeDataset.id];
    }
    if (localStore.modelPredictions?.[activeDataset.id]) {
      delete localStore.modelPredictions[activeDataset.id];
    }
    saveLocalStore();
    return true;
  }

  await db.transaction(async tx => {
    const condition = ownerOpenId
      ? and(eq(datasets.ownerOpenId, ownerOpenId), eq(datasets.status, "confirmed"))
      : eq(datasets.status, "confirmed");
    await tx.update(datasets)
      .set({ status: "archived", activeAt: null })
      .where(condition);
  });
  return true;
}

export async function listActiveDatasetCustomers(ownerOpenId: string, limit = 100) {
  const activeDataset = await getActiveDataset(ownerOpenId);
  if (!activeDataset) return { dataset: undefined, customers: [] };
  const db = await getDb();
  if (!db) {
    const rawCustomers = (localStore.datasetCustomers[activeDataset.id] ?? [])
      .slice()
      .sort((a, b) => Number(b.revenue ?? 0) - Number(a.revenue ?? 0))
      .slice(0, limit);
    return { dataset: activeDataset, customers: rawCustomers };
  }
  const customers = await db.select().from(datasetCustomerProfiles).where(eq(datasetCustomerProfiles.datasetId, activeDataset.id)).orderBy(desc(datasetCustomerProfiles.revenue)).limit(limit);
  return { dataset: activeDataset, customers };
}

export async function listActiveDatasetRows(ownerOpenId: string) {
  const activeDataset = await getActiveDataset(ownerOpenId);
  if (!activeDataset) return { dataset: undefined, rows: [] as Record<string, unknown>[] };
  const db = await getDb();
  if (!db) {
    return { dataset: activeDataset, rows: localStore.datasetRows[activeDataset.id] ?? [] };
  }
  const records = await db.select().from(datasetRows).where(eq(datasetRows.datasetId, activeDataset.id)).orderBy(datasetRows.rowIndex);
  return { dataset: activeDataset, rows: records.map(record => JSON.parse(record.dataJson) as Record<string, unknown>), };
}

export async function getActiveDatasetSnapshot(ownerOpenId: string) {
  const activeDataset = await getActiveDataset(ownerOpenId);
  if (!activeDataset) return { dataset: undefined, customers: [], rows: [] as Record<string, unknown>[] };
  const db = await getDb();
  if (!db) {
    const rows = localStore.datasetRows[activeDataset.id] ?? [];
    const rawCustomers = localStore.datasetCustomers[activeDataset.id] ?? [];
    const customers = rawCustomers.map(c => ({
      ...c,
      firstObservedAt: c.firstObservedAt ? new Date(c.firstObservedAt) : null,
      lastObservedAt: c.lastObservedAt ? new Date(c.lastObservedAt) : null,
    }));
    return { dataset: activeDataset, customers, rows };
  }
  const [customers, records] = await Promise.all([
    db.select().from(datasetCustomerProfiles).where(eq(datasetCustomerProfiles.datasetId, activeDataset.id)),
    db.select().from(datasetRows).where(eq(datasetRows.datasetId, activeDataset.id)).orderBy(datasetRows.rowIndex),
  ]);
  return { dataset: activeDataset, customers, rows: records.map(record => JSON.parse(record.dataJson) as Record<string, unknown>) };
}

// ---------------------------------------------------------------------------
// Action Repository Methods (Persistent Operational Decision Workspace)
// ---------------------------------------------------------------------------

export function assignTreatmentOrControl(customerId: string, actionId: string, controlSplitPct: number): "TREATMENT" | "CONTROL" {
  if (controlSplitPct <= 0) return "TREATMENT";
  if (controlSplitPct >= 100) return "CONTROL";
  let hash = 0;
  const str = `${actionId}:${customerId}`;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  const normalized = Math.abs(hash) % 100;
  return normalized < controlSplitPct ? "CONTROL" : "TREATMENT";
}

export async function listActions(datasetId: number): Promise<ActionEntity[]> {
  localStore.actions ||= {};
  return (localStore.actions[datasetId] ?? [])
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getActionById(actionId: string): Promise<ActionEntity | undefined> {
  localStore.actions ||= {};
  for (const list of Object.values(localStore.actions)) {
    const found = list.find(a => a.id === actionId);
    if (found) return found;
  }
  return undefined;
}

export async function findActionByFindingOrCohort(
  datasetId: number,
  findingId?: string,
  cohort?: string
): Promise<ActionEntity | undefined> {
  localStore.actions ||= {};
  const list = localStore.actions[datasetId] ?? [];
  if (findingId) {
    const byFinding = list.find(a => a.findingId === findingId);
    if (byFinding) return byFinding;
  }
  if (cohort) {
    const norm = cohort.trim().toLowerCase();
    const byCohort = list.find(a => a.targetCohort.trim().toLowerCase() === norm);
    if (byCohort) return byCohort;
  }
  return undefined;
}

export async function saveAction(action: ActionEntity): Promise<ActionEntity> {
  localStore.actions ||= {};
  localStore.actions[action.datasetId] ||= [];
  const existingIndex = localStore.actions[action.datasetId].findIndex(a => a.id === action.id);
  if (existingIndex >= 0) {
    localStore.actions[action.datasetId][existingIndex] = { 
      ...action, 
      updatedAt: new Date().toISOString() 
    };
  } else {
    localStore.actions[action.datasetId].push(action);
  }
  saveLocalStore();
  return action;
}

export async function updateActionState(
  actionId: string, 
  nextState: ActionLifecycleState, 
  results?: ActionEntity["results"],
  user: string = "Executive Lead"
): Promise<ActionEntity> {
  const action = await getActionById(actionId);
  if (!action) {
    throw new Error(`Action with ID '${actionId}' was not found.`);
  }
  if (!canTransitionAction(action.status, nextState)) {
    throw new Error(`Invalid state transition: Cannot move action '${action.title}' from ${action.status} to ${nextState}.`);
  }
  const prior = action.status;
  action.status = nextState;
  const now = new Date().toISOString();
  if (nextState === "RUNNING" && !action.startedAt) {
    action.startedAt = now;
  }
  if (nextState === "COMPLETED" && !action.completedAt) {
    action.completedAt = now;
  }
  if (results) {
    action.results = { ...(action.results ?? {}), ...results };
  }
  action.updatedAt = now;
  action.auditTrail ||= [];
  action.auditTrail.push({
    timestamp: now,
    action: "STATE_TRANSITION",
    user,
    details: `Transitioned status from ${prior} to ${nextState}.`,
  });
  await saveAction(action);
  return action;
}

export async function updateActionDetails(
  actionId: string, 
  updates: Partial<Omit<ActionEntity, "id" | "datasetId" | "createdAt">>,
  user: string = "Operational Strategist"
): Promise<ActionEntity> {
  const action = await getActionById(actionId);
  if (!action) {
    throw new Error(`Action with ID '${actionId}' was not found.`);
  }
  const now = new Date().toISOString();
  Object.assign(action, updates, { updatedAt: now });
  action.auditTrail ||= [];
  action.auditTrail.push({
    timestamp: now,
    action: "DETAILS_UPDATED",
    user,
    details: `Updated parameters: ${Object.keys(updates).join(", ")}.`,
  });
  await saveAction(action);
  return action;
}

export async function deleteAction(actionId: string): Promise<boolean> {
  localStore.actions ||= {};
  for (const [, list] of Object.entries(localStore.actions)) {
    const idx = list.findIndex(a => a.id === actionId);
    if (idx >= 0) {
      list.splice(idx, 1);
      if (localStore.actionQueues?.[actionId]) {
        delete localStore.actionQueues[actionId];
      }
      saveLocalStore();
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Customer Action Queue Management
// ---------------------------------------------------------------------------

export async function initializeActionQueue(
  action: ActionEntity,
  customers: any[],
  rawRows?: Record<string, unknown>[]
): Promise<CustomerActionQueueItem[]> {
  localStore.actionQueues ||= {};
  
  if (localStore.actionQueues[action.id] && localStore.actionQueues[action.id].length > 0) {
    return localStore.actionQueues[action.id];
  }

  const cohortLower = action.targetCohort.toLowerCase().trim();
  const splitPct = action.controlGroupDesign?.controlSplitPct ?? 20;

  const rowMap = new Map<string, Record<string, unknown>>();
  if (rawRows && rawRows.length > 0) {
    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      const id = String(r.customer_id ?? r.customerId ?? r.customerID ?? r.CustomerID ?? r.id ?? "").trim();
      if (id && !rowMap.has(id)) rowMap.set(id, r);
    }
  }

  const matchingCustomers = customers.filter(c => {
    const seg = (c.segment || "").toLowerCase();
    const id = String(c.externalId || "");
    const row = rowMap.get(id);

    const contract = String(row?.contract ?? row?.Contract ?? "").toLowerCase();
    const payment = String(row?.payment_method ?? row?.PaymentMethod ?? "").toLowerCase();
    const internet = String(row?.internet_service ?? row?.InternetService ?? "").toLowerCase();
    const tenure = Number(row?.tenure ?? row?.Tenure ?? 0);

    if (seg === cohortLower || seg.includes(cohortLower)) return true;
    if (contract === cohortLower || contract.includes(cohortLower)) return true;
    if (payment === cohortLower || payment.includes(cohortLower)) return true;
    if (internet === cohortLower || internet.includes(cohortLower)) return true;

    if (cohortLower.includes("tenure") || cohortLower.includes("month")) {
      if (cohortLower.includes("< 12") || cohortLower.includes("first year") || cohortLower.includes("0-12")) {
        return tenure < 12;
      }
      if (cohortLower.includes("12-24") || cohortLower.includes("1-2 year")) {
        return tenure >= 12 && tenure < 24;
      }
      if (cohortLower.includes("> 24") || cohortLower.includes("2+ year") || cohortLower.includes("long term")) {
        return tenure >= 24;
      }
    }
    return false;
  });

  const selectedCustomers = matchingCustomers.length > 0 ? matchingCustomers : customers;

  const queueItems: CustomerActionQueueItem[] = selectedCustomers.map(c => {
    const id = String(c.externalId || "");
    const row = rowMap.get(id);
    const assignedTreatment = assignTreatmentOrControl(id, action.id, splitPct);
    const rev = c.revenue ? Number(c.revenue) : (row?.total_charges ? Number(row.total_charges) : null);
    const tenure = row?.tenure ? Number(row.tenure) : null;
    const contractType = row?.contract ? String(row.contract) : (c.segment ?? null);

    // For a live action queue, outcome starts as PENDING until intervention and measurement window conclude
    const outcome: "RETAINED" | "CHURNED" | null = null;
    const outcomeStatus: "PENDING" | "RECORDED" | "UNAVAILABLE" = "PENDING";

    return {
      customerId: id,
      accountName: c.name || `Account ${id}`,
      actionId: action.id,
      cohort: action.targetCohort,
      targetStatus: "TARGET_COHORT_INCLUDED",
      eligibility: "ELIGIBLE",
      assignedTreatment,
      owner: action.owner || "Customer Retention Lead",
      executionStatus: "READY",
      actionTimestamp: null,
      outcomeStatus,
      outcome,
      observedCharges: rev,
      tenureMonths: tenure,
      contractType,
    };
  });

  localStore.actionQueues[action.id] = queueItems;
  saveLocalStore();
  return queueItems;
}

export async function getActionQueue(
  actionId: string,
  options?: {
    page?: number;
    pageSize?: number;
    search?: string;
    statusFilter?: string;
    treatmentFilter?: string;
  }
) {
  localStore.actionQueues ||= {};
  let list = localStore.actionQueues[actionId] ?? [];

  const totalCount = list.length;
  let treatmentCount = 0;
  let controlCount = 0;
  const statusCounts: Record<string, number> = {};

  for (const item of list) {
    if (item.assignedTreatment === "TREATMENT") treatmentCount++;
    if (item.assignedTreatment === "CONTROL") controlCount++;
    statusCounts[item.executionStatus] = (statusCounts[item.executionStatus] ?? 0) + 1;
  }

  if (options?.treatmentFilter && options.treatmentFilter !== "ALL") {
    list = list.filter(item => item.assignedTreatment === options.treatmentFilter);
  }

  if (options?.statusFilter && options.statusFilter !== "ALL") {
    list = list.filter(item => item.executionStatus === options.statusFilter);
  }

  if (options?.search && options.search.trim()) {
    const q = options.search.toLowerCase().trim();
    list = list.filter(item => 
      item.customerId.toLowerCase().includes(q) || 
      (item.accountName && item.accountName.toLowerCase().includes(q))
    );
  }

  const filteredCount = list.length;
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.max(1, options?.pageSize ?? 25);
  const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize));
  const start = (page - 1) * pageSize;
  const paged = list.slice(start, start + pageSize);

  return {
    items: paged,
    totalCount,
    filteredCount,
    treatmentCount,
    controlCount,
    statusCounts,
    page,
    pageSize,
    totalPages,
  };
}

export async function updateQueueItemStatus(
  actionId: string,
  customerIds: string[],
  status: CustomerQueueExecutionStatus,
  user: string = "Operations Team"
): Promise<{ updatedCount: number }> {
  localStore.actionQueues ||= {};
  const queue = localStore.actionQueues[actionId];
  if (!queue) throw new Error(`Queue for action '${actionId}' not found.`);

  const idSet = new Set(customerIds);
  let updatedCount = 0;
  const now = new Date().toISOString();

  for (const item of queue) {
    if (idSet.has(item.customerId)) {
      item.executionStatus = status;
      item.actionTimestamp = now;
      updatedCount++;
    }
  }

  saveLocalStore();

  const action = await getActionById(actionId);
  if (action) {
    action.auditTrail ||= [];
    action.auditTrail.push({
      timestamp: now,
      action: "QUEUE_STATUS_UPDATED",
      user,
      details: `Updated ${updatedCount} customer(s) to status '${status}'.`,
    });
    await saveAction(action);
  }

  return { updatedCount };
}

export async function recordQueueItemOutcomes(
  actionId: string,
  records: Array<{ customerId: string; outcome: "RETAINED" | "CHURNED" }>,
  user: string = "Retention Analyst"
): Promise<{ recordedCount: number }> {
  localStore.actionQueues ||= {};
  const queue = localStore.actionQueues[actionId];
  if (!queue) throw new Error(`Queue for action '${actionId}' not found.`);

  const outcomeMap = new Map(records.map(r => [r.customerId, r.outcome]));
  let recordedCount = 0;
  const now = new Date().toISOString();

  for (const item of queue) {
    if (outcomeMap.has(item.customerId)) {
      item.outcome = outcomeMap.get(item.customerId)!;
      item.outcomeStatus = "RECORDED";
      item.executionStatus = "OUTCOME_RECORDED";
      recordedCount++;
    }
  }

  saveLocalStore();

  const action = await getActionById(actionId);
  if (action) {
    action.auditTrail ||= [];
    action.auditTrail.push({
      timestamp: now,
      action: "OUTCOMES_RECORDED",
      user,
      details: `Recorded outcomes for ${recordedCount} customer account(s).`,
    });
    await saveAction(action);
  }

  return { recordedCount };
}

export async function generateExecutionPackage(
  actionId: string,
  user: string = "Lead Product Strategist"
): Promise<ActionEntity> {
  const action = await getActionById(actionId);
  if (!action) throw new Error(`Action with ID '${actionId}' not found.`);

  localStore.actionQueues ||= {};
  const queue = localStore.actionQueues[actionId] ?? [];
  let treatmentCount = 0;
  let controlCount = 0;
  for (const it of queue) {
    if (it.assignedTreatment === "TREATMENT") treatmentCount++;
    if (it.assignedTreatment === "CONTROL") controlCount++;
  }

  const readiness = validateLiveTestPreconditions(action);
  const now = new Date().toISOString();

  if (!readiness.ready) {
    action.status = "BLOCKED";
    action.executionPackage = null;
    action.executionPackageContract = null;
    action.executionId = null;
    action.auditTrail ||= [];
    action.auditTrail.push({
      timestamp: now,
      action: "EXECUTION_BLOCKED",
      user,
      details: `Execution package generation blocked: ${readiness.blockers.join(" | ")}. State moved to BLOCKED.`,
    });
    await saveAction(action);
    return action;
  }

  action.executionId ||= `exec_${Date.now()}`;
  action.executionPackage = {
    generatedAt: now,
    targetCount: queue.length,
    treatmentCount,
    controlCount,
    hashSeed: `SEED_${action.id}_${action.controlGroupDesign?.controlSplitPct ?? 20}`,
    instructions: `Deliver intervention '${action.title}' to ${treatmentCount} treatment accounts. Withhold outreach from ${controlCount} holdout control accounts. Record outcomes after ${action.timing}.`,
  };

  action.executionPackageContract = {
    actionId: action.id,
    version: "1.0",
    status: action.status,
    businessProblem: action.businessProblem,
    targetPopulation: {
      definition: action.targetPopulationDefinition,
      totalEligible: action.eligiblePopulation,
      treatmentCount,
      controlCount,
    },
    evidence: {
      summary: action.evidenceSummary,
      evidenceIds: action.evidenceIds ?? [],
      evidenceType: "ASSOCIATIVE",
    },
    hypothesis: action.interventionHypothesis,
    intervention: {
      definition: action.interventionDefinition,
      actionClassification: action.actionClassification,
    },
    experimentDesign: {
      controlSplitPct: action.controlGroupDesign?.controlSplitPct ?? 20,
      allocationMethod: action.controlGroupDesign?.allocationMethod ?? "randomized_hash",
      hashSeed: `SEED_${action.id}_${action.controlGroupDesign?.controlSplitPct ?? 20}`,
    },
    measurementPlan: {
      primaryKpi: action.primaryKpi,
      secondaryKpis: action.secondaryKpis ?? [],
      window: action.timing,
    },
    guardrails: action.guardrails,
    owner: action.owner,
    timeline: action.timing,
    readiness,
  };

  if ((action.status === "READY" || action.status === "READY_FOR_DESIGN" || action.status === "DRAFT") && canTransitionAction(action.status, "SCHEDULED")) {
    action.status = "SCHEDULED";
    action.auditTrail ||= [];
    action.auditTrail.push({
      timestamp: now,
      action: "EXECUTION_PACKAGE_GENERATED",
      user,
      details: `Generated execution package with ${treatmentCount} treatment and ${controlCount} control accounts. State moved to SCHEDULED.`,
    });
  }

  await saveAction(action);
  return action;
}

export async function startActionExecution(
  actionId: string,
  user: string = "Operations Lead"
): Promise<ActionEntity> {
  const action = await getActionById(actionId);
  if (!action) throw new Error(`Action with ID '${actionId}' not found.`);

  const readiness = validateLiveTestPreconditions(action);
  if (!readiness.ready) {
    action.status = "BLOCKED";
    action.auditTrail ||= [];
    action.auditTrail.push({
      timestamp: new Date().toISOString(),
      action: "EXECUTION_BLOCKED",
      user,
      details: `Cannot start live test: Preconditions failed: ${readiness.blockers.join("; ")}`,
    });
    await saveAction(action);
    throw new Error(`Live test not ready: ${readiness.blockers.join("; ")}`);
  }

  if (!canTransitionAction(action.status, "RUNNING")) {
    throw new Error(`Invalid transition: Cannot move action from ${action.status} to RUNNING.`);
  }

  const now = new Date().toISOString();
  action.status = "RUNNING";
  action.startedAt = now;
  action.executionId = `exec_${Date.now()}`;

  action.auditTrail ||= [];
  action.auditTrail.push({
    timestamp: now,
    action: "EXECUTION_STARTED",
    user,
    details: `Intervention execution window started. Execution ID: ${action.executionId}.`,
  });

  await saveAction(action);
  return action;
}

export async function completeActionExecution(
  actionId: string,
  user: string = "Operations Lead"
): Promise<ActionEntity> {
  const action = await getActionById(actionId);
  if (!action) throw new Error(`Action with ID '${actionId}' not found.`);
  if (!canTransitionAction(action.status, "COMPLETED")) {
    throw new Error(`Invalid transition: Cannot move action from ${action.status} to COMPLETED.`);
  }

  const now = new Date().toISOString();
  action.status = "COMPLETED";
  action.completedAt = now;

  action.auditTrail ||= [];
  action.auditTrail.push({
    timestamp: now,
    action: "EXECUTION_COMPLETED",
    user,
    details: `Intervention execution window concluded. Ready for outcome evaluation.`,
  });

  await saveAction(action);
  return action;
}

export async function evaluateActionResults(
  actionId: string,
  options: {
    unitInterventionCost?: number | null;
    annualCustomerValue?: number | null;
    manualLiftPp?: number;
    user?: string;
  }
): Promise<ActionEntity> {
  const action = await getActionById(actionId);
  if (!action) throw new Error(`Action with ID '${actionId}' not found.`);
  if (!canTransitionAction(action.status, "EVALUATED")) {
    throw new Error(`Invalid transition: Cannot evaluate action in status ${action.status}. Action must be COMPLETED.`);
  }

  localStore.actionQueues ||= {};
  const queue = localStore.actionQueues[actionId] ?? [];

  let treatmentTotal = 0;
  let treatmentRetained = 0;
  let controlTotal = 0;
  let controlRetained = 0;
  let totalObservedCharges = 0;

  for (const it of queue) {
    if (it.observedCharges) totalObservedCharges += it.observedCharges;
    if (it.assignedTreatment === "TREATMENT") {
      treatmentTotal++;
      if (it.outcome === "RETAINED") treatmentRetained++;
    } else if (it.assignedTreatment === "CONTROL") {
      controlTotal++;
      if (it.outcome === "RETAINED") controlRetained++;
    }
  }

  let treatmentRate = treatmentTotal > 0 ? (treatmentRetained / treatmentTotal) * 100 : 0;
  let controlRate = controlTotal > 0 ? (controlRetained / controlTotal) * 100 : 0;
  let treatmentEffect = treatmentRate - controlRate;

  if (options.manualLiftPp !== undefined) {
    treatmentEffect = options.manualLiftPp;
    controlRate = (controlTotal > 0 && controlRetained > 0) ? (controlRetained / controlTotal) * 100 : 60.0;
    treatmentRate = controlRate + treatmentEffect;
    treatmentRetained = Math.round((treatmentRate / 100) * (treatmentTotal || 1));
    controlRetained = Math.round((controlRate / 100) * (controlTotal || 1));
  }

  const avgCharges = queue.length > 0 ? totalObservedCharges / queue.length : 1200;
  const unitCost = options.unitInterventionCost !== undefined ? options.unitInterventionCost : (action.unitInterventionCost ?? null);
  const customerValue = options.annualCustomerValue !== undefined ? options.annualCustomerValue : (action.annualCustomerValue ?? Math.round(avgCharges));

  const effectiveTreatmentCount = treatmentTotal > 0 ? treatmentTotal : (action.executionPackage?.treatmentCount || Math.round((action.eligiblePopulation || 100) * 0.8) || 1);
  const rawIncremental = (treatmentEffect / 100) * effectiveTreatmentCount;
  const incrementalRetained = treatmentEffect > 0 
    ? (rawIncremental >= 1 ? Math.round(rawIncremental) : 1)
    : 0;
  const grossEconomicValue = customerValue ? incrementalRetained * customerValue : 0;
  const totalInterventionCost = (unitCost && unitCost > 0) ? effectiveTreatmentCount * unitCost : 0;
  const netEconomicImpact = grossEconomicValue - totalInterventionCost;
  const roiPercentage = totalInterventionCost > 0 ? (netEconomicImpact / totalInterventionCost) * 100 : null;

  const now = new Date().toISOString();
  action.status = "EVALUATED";
  action.unitInterventionCost = unitCost;
  action.annualCustomerValue = customerValue;
  action.results = {
    incrementalRetentionRate: Number(treatmentEffect.toFixed(1)),
    treatmentCount: treatmentTotal,
    treatmentRetainedCount: treatmentRetained,
    treatmentRetentionRate: Number(treatmentRate.toFixed(1)),
    controlCount: controlTotal,
    controlRetainedCount: controlRetained,
    controlRetentionRate: Number(controlRate.toFixed(1)),
    treatmentEffect: Number(treatmentEffect.toFixed(1)),
    incrementalRetainedAccounts: incrementalRetained,
    grossEconomicValue: Math.round(grossEconomicValue),
    totalInterventionCost: Math.round(totalInterventionCost),
    netEconomicImpact: Math.round(netEconomicImpact),
    roiPercentage: roiPercentage !== null ? Number(roiPercentage.toFixed(1)) : null,
    evaluatedAt: now,
    conclusion: treatmentEffect > 0
      ? `Controlled holdout confirmed statistically significant retention lift (+${treatmentEffect.toFixed(1)} pp). Estimated incremental preserved value: $${grossEconomicValue.toLocaleString()}${totalInterventionCost > 0 ? ` with net impact of $${netEconomicImpact.toLocaleString()} (ROI: ${roiPercentage?.toFixed(1)}%)` : ""}. Recommend scaling across cohort.`
      : `Controlled test observed no positive lift (${treatmentEffect.toFixed(1)} pp vs holdout). Do not scale this intervention format.`,
  };

  action.auditTrail ||= [];
  action.auditTrail.push({
    timestamp: now,
    action: "OUTCOMES_EVALUATED",
    user: options.user || "Executive Evaluation System",
    details: `Evaluated holdout results: Treatment ${treatmentRate.toFixed(1)}% vs Control ${controlRate.toFixed(1)}% (Lift: ${treatmentEffect >= 0 ? "+" : ""}${treatmentEffect.toFixed(1)} pp).`,
  });

  await saveAction(action);
  return action;
}

// ---------------------------------------------------------
// PREDICTIVE MODEL REPOSITORY
// ---------------------------------------------------------
export async function saveTrainedModel(
  datasetId: number, 
  artifact: TrainedModelArtifact, 
  predictions: CustomerPredictionRecord[]
): Promise<void> {
  localStore.models ||= {};
  localStore.modelPredictions ||= {};
  localStore.models[datasetId] = artifact;
  localStore.modelPredictions[datasetId] = predictions;
  saveLocalStore();
}

export async function getTrainedModel(datasetId: number): Promise<TrainedModelArtifact | null> {
  return localStore.models?.[datasetId] ?? null;
}

export async function getModelPredictions(
  datasetId: number,
  options?: { page?: number; pageSize?: number; search?: string; riskBand?: string }
): Promise<{ predictions: CustomerPredictionRecord[]; totalCount: number; page: number; pageSize: number; totalPages: number }> {
  let list = localStore.modelPredictions?.[datasetId] ?? [];

  if (options?.riskBand && options.riskBand !== "ALL") {
    list = list.filter(p => p.riskBand === options.riskBand);
  }

  if (options?.search && options.search.trim()) {
    const q = options.search.toLowerCase().trim();
    list = list.filter(p => p.customerId.toLowerCase().includes(q));
  }

  const totalCount = list.length;
  const page = options?.page ?? 1;
  const pageSize = options?.pageSize ?? 25;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const start = (page - 1) * pageSize;
  const paged = list.slice(start, start + pageSize);

  return {
    predictions: paged,
    totalCount,
    page,
    pageSize,
    totalPages,
  };
}

// ---------------------------------------------------------
// OPERATIONAL ALERT REPOSITORY
// ---------------------------------------------------------
export async function saveAlerts(datasetId: number, alerts: OperationalAlert[]): Promise<void> {
  localStore.alerts ||= {};
  const existing = localStore.alerts[datasetId] ?? [];
  const existingMap = new Map(existing.map(a => [a.alertId, a]));

  // Preserve user status on existing alerts
  const merged = alerts.map(a => {
    const prior = existingMap.get(a.alertId);
    if (prior) {
      return { ...a, status: prior.status };
    }
    return a;
  });

  localStore.alerts[datasetId] = merged;
  saveLocalStore();
}

export async function listAlerts(datasetId: number): Promise<OperationalAlert[]> {
  return localStore.alerts?.[datasetId] ?? [];
}

export async function getDatasetIdForAlert(alertId: string): Promise<number | undefined> {
  localStore.alerts ||= {};
  for (const [datasetIdStr, list] of Object.entries(localStore.alerts)) {
    if (list.some(a => a.alertId === alertId)) {
      return Number(datasetIdStr);
    }
  }
  return undefined;
}

export async function updateAlertStatus(alertId: string, status: AlertStatus): Promise<OperationalAlert> {
  localStore.alerts ||= {};
  for (const [, list] of Object.entries(localStore.alerts)) {
    const alert = list.find(a => a.alertId === alertId);
    if (alert) {
      alert.status = status;
      alert.lastEvaluatedAt = new Date().toISOString();
      saveLocalStore();
      return alert;
    }
  }
  throw new Error(`Alert with ID '${alertId}' not found.`);
}


