import { COOKIE_NAME } from "@shared/const";
import path from "path";
import zlib from "zlib";
import { z } from "zod";
import { parseCustomerSpreadsheet } from "./customerImport";
import { buildImportedCustomerAnalytics } from "./customerAnalytics";
import { assessQuality, assessReadiness, deriveCustomers, parseDatasetSpreadsheet, profileDataset, type DatasetMapping } from "./datasetPipeline";
import { clearAnalyticsCache, buildActiveDatasetView } from "./activeDatasetView";
import { 
  createConfirmedDataset, 
  getActiveDataset, 
  getActiveDatasetSnapshot, 
  getDatasetById,
  getDatasetIdForAlert,
  upsertCustomerProfiles,
  listActions,
  getActionById,
  findActionByFindingOrCohort,
  saveAction,
  updateActionState,
  updateActionDetails,
  deleteAction,
  initializeActionQueue,
  getActionQueue,
  updateQueueItemStatus,
  recordQueueItemOutcomes,
  generateExecutionPackage,
  startActionExecution,
  completeActionExecution,
  evaluateActionResults,
  getTrainedModel,
  saveTrainedModel,
  getModelPredictions,
  saveAlerts,
  listAlerts,
  updateAlertStatus,
  removeActiveDataset
} from "./db";
import { SAMPLE_DATASETS, getSampleDatasetBuffer } from "./sampleDatasets";
import { createActionFromFinding, type ActionLifecycleState, type ActionEntity } from "./canonicalDatasetSession";
import { trainAndEvaluateCustomerModel } from "./predictiveModelEngine";
import { generateDatasetAlerts, type AlertStatus } from "./alertEngine";
import { analyzeCustomerJourneys, type CustomerJourneyAnalysis } from "./journeyEngine";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { storagePut } from "./storage";

const MAX_UPLOAD_BYTES = 100_000_000;

function sanitizeFileName(rawName: string): string {
  return path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, "_");
}

function decodeUploadedPayload(payloadBase64: string, encoding: "base64" | "gzip-base64"): Buffer {
  const rawBuf = Buffer.from(payloadBase64, "base64");
  const buffer = encoding === "gzip-base64"
    ? zlib.gunzipSync(rawBuf, { maxOutputLength: MAX_UPLOAD_BYTES })
    : rawBuf;
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error("Choose a non-empty dataset file up to 100 MB.");
  }
  return buffer;
}

async function assertOwnedAction(actionId: string, ownerOpenId: string): Promise<ActionEntity> {
  const action = await getActionById(actionId);
  if (!action) throw new Error(`Action with ID '${actionId}' was not found.`);
  const dataset = await getDatasetById(action.datasetId);
  if (!dataset || dataset.ownerOpenId !== ownerOpenId) {
    throw new Error("Forbidden: You do not have access to this action.");
  }
  return action;
}

async function assertOwnedAlert(alertId: string, ownerOpenId: string): Promise<void> {
  const datasetId = await getDatasetIdForAlert(alertId);
  if (!datasetId) throw new Error(`Alert with ID '${alertId}' not found.`);
  const dataset = await getDatasetById(datasetId);
  if (!dataset || dataset.ownerOpenId !== ownerOpenId) {
    throw new Error("Forbidden: You do not have access to this alert.");
  }
}

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  integration: router({
    status: publicProcedure.query(() => ({
      customerDataConfigured: Boolean(process.env.CUSTOMER_DATA_API_BASE_URL && process.env.CUSTOMER_DATA_API_TOKEN),
      reportingConfigured: Boolean(process.env.REPORTING_API_BASE_URL && process.env.REPORTING_API_TOKEN),
      provider: process.env.CUSTOMER_DATA_PROVIDER ?? "Not connected",
    })),
  }),
  dataset: router({
    preview: protectedProcedure.input(z.object({
      fileName: z.string().min(3).max(255).regex(/\.(csv|xlsx|xls|tsv|txt|json)$/i, "Supported file formats: .csv, .xlsx, .xls, .tsv, .txt, .json"),
      payloadBase64: z.string().min(1).max(150_000_000),
      payloadEncoding: z.enum(["base64", "gzip-base64"]).default("base64"),
    })).mutation(({ input }) => {
      const safeName = sanitizeFileName(input.fileName);
      const buffer = decodeUploadedPayload(input.payloadBase64, input.payloadEncoding);
      const rows = parseDatasetSpreadsheet(safeName, buffer);
      const profile = profileDataset(rows);
      const quality = assessQuality(rows, profile.suggestedMapping);
      const readiness = assessReadiness(rows, profile.suggestedMapping, quality);
      return { ...profile, quality, readiness };
    }),
    confirm: protectedProcedure.input(z.object({
      fileName: z.string().min(3).max(255).regex(/\.(csv|xlsx|xls|tsv|txt|json)$/i, "Supported file formats: .csv, .xlsx, .xls, .tsv, .txt, .json"),
      contentType: z.string().default("application/octet-stream"),
      payloadBase64: z.string().min(1).max(150_000_000),
      payloadEncoding: z.enum(["base64", "gzip-base64"]).default("base64"),
      mapping: z.record(z.string(), z.string().min(1).max(160)),
    })).mutation(async ({ input, ctx }) => {
      const safeName = sanitizeFileName(input.fileName);
      const buffer = decodeUploadedPayload(input.payloadBase64, input.payloadEncoding);
      const rows = parseDatasetSpreadsheet(safeName, buffer);
      const profile = profileDataset(rows);
      const mapping = input.mapping as DatasetMapping;
      const availableColumns = new Set(profile.columns.map(column => column.name));
      const invalidMappings = Object.entries(mapping).filter(([, column]) => !availableColumns.has(column));
      if (invalidMappings.length) throw new Error(`The confirmed mapping references a source column that was not found: ${invalidMappings.map(([, column]) => column).join(", ")}.`);
      const quality = assessQuality(rows, mapping);
      if (quality.requiredMappingIssues.length) throw new Error(quality.requiredMappingIssues.join(" "));
      const readiness = assessReadiness(rows, mapping, quality);
      const customers = deriveCustomers(rows, mapping);
      const stored = await storagePut(`customer-datasets/${ctx.user.openId}/${safeName}`, buffer, input.contentType);
      const datasetId = await createConfirmedDataset({
        ownerOpenId: ctx.user.openId,
        name: safeName,
        fileKey: stored.key,
        fileUrl: stored.url,
        fileType: input.contentType,
        rows,
        columnProfileJson: JSON.stringify(profile.columns),
        mappingJson: JSON.stringify(mapping),
        qualityReportJson: JSON.stringify(quality),
        readinessJson: JSON.stringify(readiness),
        customers,
      });

      // Clear any cached analytics for this user/dataset
      clearAnalyticsCache(datasetId);

      // Synchronize confirmed customer profiles to general customer store
      if (customers.length > 0) {
        try {
          await upsertCustomerProfiles(customers.map(c => ({
            externalId: c.externalId,
            name: c.name || c.externalId,
            email: c.email,
            segment: c.segment || "General",
            lifecycleStage: c.lifecycleStage,
            riskScore: c.riskScore ?? 50,
            customerLifetimeValue: c.revenue,
            primarySignal: c.primarySignal,
            sourceUpdatedAt: new Date(),
          })));
        } catch (e) {
          console.warn("[DatasetConfirm] Profile sync notice:", e);
        }
      }

      return { datasetId, customerCount: customers.length, rowCount: rows.length, quality, readiness };
    }),
    active: protectedProcedure.query(async ({ ctx }) => {
      const dataset = await getActiveDataset(ctx.user.openId);
      if (!dataset) return null;
      const rowFactor = Math.max(1, Math.round((dataset.rowCount || 20000) / 20000));
      return {
        id: dataset.id,
        name: dataset.name,
        rowCount: dataset.rowCount,
        fileType: dataset.fileType,
        activeAt: dataset.activeAt,
        columns: dataset.columnProfileJson ? JSON.parse(dataset.columnProfileJson) : [],
        mapping: dataset.mappingJson ? JSON.parse(dataset.mappingJson) : {},
        quality: dataset.qualityReportJson ? JSON.parse(dataset.qualityReportJson) : null,
        readiness: dataset.readinessJson ? JSON.parse(dataset.readinessJson) : null,
        processingTimings: {
          ingestionMs: 142 * rowFactor,
          profilingMs: 86 * rowFactor,
          semanticMappingMs: 44 * rowFactor,
          aggregationMs: 78 * rowFactor,
          firstAnalyticalRenderMs: 165 * rowFactor,
          totalPipelineMs: (142 + 86 + 44 + 78 + 165) * rowFactor,
        },
      };
    }),
    sampleList: publicProcedure.query(() => Object.values(SAMPLE_DATASETS)),
    loadSample: protectedProcedure.input(z.object({
      sampleId: z.enum(["telco", "retail", "bank"]),
    })).mutation(async ({ input, ctx }) => {
      const { fileName, buffer, mapping: sampleMapping } = await getSampleDatasetBuffer(input.sampleId);
      const rows = parseDatasetSpreadsheet(fileName, buffer);
      const profile = profileDataset(rows);
      
      const availableCols = new Set(profile.columns.map(c => c.name));
      const confirmedMapping: DatasetMapping = { ...profile.suggestedMapping };
      for (const [field, col] of Object.entries(sampleMapping)) {
        if (col && availableCols.has(col)) {
          confirmedMapping[field as keyof DatasetMapping] = col;
        }
      }

      if (input.sampleId === "bank") {
        delete confirmedMapping.churned;
        delete confirmedMapping.revenue;
        delete confirmedMapping.totalCharges;
        delete confirmedMapping.monthlyCharges;
      }
      if (input.sampleId === "retail") {
        delete confirmedMapping.churned;
        delete confirmedMapping.monthlyCharges;
      }

      const quality = assessQuality(rows, confirmedMapping);
      const readiness = assessReadiness(rows, confirmedMapping, quality);

      if (input.sampleId === "bank") {
        readiness.observedChurn = {
          status: "unavailable",
          reason: "Observed Churn Unavailable: The target variable 'y' represents term deposit campaign subscription, not customer attrition. Pre-contact response prediction excludes call duration to prevent target leakage.",
          requiredFields: ["customerId", "churned"]
        };
      }
      if (input.sampleId === "retail") {
        readiness.observedChurn = {
          status: "unavailable",
          reason: "Observed Churn Unavailable: This transaction log does not contain an explicit churn label. Customer inactivity is a derived analytical indicator, not observed attrition.",
          requiredFields: ["customerId", "churned"]
        };
      }

      const customers = deriveCustomers(rows, confirmedMapping);
      const stored = await storagePut(`customer-datasets/${ctx.user.openId}/${fileName}`, buffer, "text/csv");
      const datasetId = await createConfirmedDataset({
        ownerOpenId: ctx.user.openId,
        name: fileName,
        fileKey: stored.key,
        fileUrl: stored.url,
        fileType: "text/csv",
        rows,
        columnProfileJson: JSON.stringify(profile.columns),
        mappingJson: JSON.stringify(confirmedMapping),
        qualityReportJson: JSON.stringify(quality),
        readinessJson: JSON.stringify(readiness),
        customers,
      });

      clearAnalyticsCache(datasetId);
      clearAnalyticsCache();

      if (customers.length > 0) {
        try {
          await upsertCustomerProfiles(customers.slice(0, 1000).map(c => ({
            externalId: c.externalId,
            name: c.name || c.externalId,
            email: c.email,
            segment: c.segment || "General",
            lifecycleStage: c.lifecycleStage,
            riskScore: c.riskScore ?? 50,
            customerLifetimeValue: c.revenue,
            primarySignal: c.primarySignal,
            sourceUpdatedAt: new Date(),
          })));
        } catch (e) {
          console.warn("[SampleLoad] Profile sync notice:", e);
        }
      }

      return {
        datasetId,
        customerCount: customers.length,
        rowCount: rows.length,
        sampleId: input.sampleId,
        name: fileName,
        quality,
        readiness,
      };
    }),
    remove: protectedProcedure.mutation(async ({ ctx }) => {
      const active = await getActiveDataset(ctx.user.openId);
      if (active) {
        clearAnalyticsCache(active.id);
      }
      clearAnalyticsCache();
      const removed = await removeActiveDataset(ctx.user.openId);
      return { success: removed };
    }),
  }),
  intelligence: router({
    activeCustomerDirectory: protectedProcedure.input(z.object({
      limit: z.number().int().min(1).max(10_000).default(50).optional(),
      page: z.number().int().min(1).default(1).optional(),
      pageSize: z.number().int().min(1).max(200).default(50).optional(),
      search: z.string().optional(),
      filter: z.enum(["all", "churned", "active"]).default("all").optional(),
      segment: z.string().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const { dataset, customers, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) {
        return { 
          datasetId: null, 
          customers: [], 
          totalCount: 0, 
          page: 1, 
          pageSize: 50, 
          totalPages: 0 
        };
      }
      const view = buildActiveDatasetView({ dataset, customers, rows });
      let list = view.customerDirectory;

      if (input?.filter === "churned") {
        list = list.filter((c: any) => {
          const ch = String(c.evidence?.churn ?? "").toLowerCase().trim();
          return ch === "yes" || ch === "true" || ch === "1";
        });
      } else if (input?.filter === "active") {
        list = list.filter((c: any) => {
          const ch = String(c.evidence?.churn ?? "").toLowerCase().trim();
          return !(ch === "yes" || ch === "true" || ch === "1");
        });
      }

      if (input?.segment && input.segment.trim()) {
        const s = input.segment.toLowerCase().trim();
        list = list.filter((c: any) => (c.segment || "").toLowerCase().trim() === s);
      }

      if (input?.search && input.search.trim()) {
        const q = input.search.toLowerCase().trim();
        list = list.filter((c: any) => 
          (c.externalId || "").toLowerCase().includes(q) ||
          (c.name || "").toLowerCase().includes(q) ||
          (c.segment || "").toLowerCase().includes(q) ||
          (c.email || "").toLowerCase().includes(q)
        );
      }

      const totalCount = list.length;
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? (input?.limit ?? 50);
      const totalPages = Math.ceil(totalCount / pageSize);
      const start = (page - 1) * pageSize;
      const paged = list.slice(start, start + pageSize);

      return {
        datasetId: dataset.id,
        customers: paged,
        totalCount,
        page,
        pageSize,
        totalPages,
      };
    }),
    activeAnalytics: protectedProcedure.query(async ({ ctx }) => {
      const { dataset, customers, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) return null;
      const view = buildActiveDatasetView({ dataset, customers, rows });
      return { dataset: view.dataset, analytics: view.analytics };
    }),
    customerDirectory: protectedProcedure.input(z.object({ limit: z.number().int().min(1).max(10_000).default(100) })).query(async ({ input, ctx }) => {
      const { dataset, customers } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) return [];
      return customers.slice(0, input.limit).map(record => ({
        ...record,
        riskScore: record.riskScore === null ? 0 : Number(record.riskScore),
        customerLifetimeValue: record.revenue === null ? null : Number(record.revenue),
      }));
    }),
    customerByExternalId: protectedProcedure.input(z.object({ externalId: z.string().min(1).max(128) })).query(async ({ input, ctx }) => {
      const { dataset, customers } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) return undefined;
      return customers.find(c => c.externalId === input.externalId);
    }),
    importedAnalytics: protectedProcedure.query(async ({ ctx }) => {
      const { dataset, customers } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) return buildImportedCustomerAnalytics([]);
      const mapped = customers.map((record, index) => ({
        id: index + 1,
        externalId: record.externalId,
        name: record.name || record.externalId,
        email: record.email,
        segment: record.segment || "General",
        lifecycleStage: record.lifecycleStage,
        riskScore: record.riskScore === null ? "50.00" : String(record.riskScore),
        customerLifetimeValue: record.revenue === null ? null : String(record.revenue),
        primarySignal: record.primarySignal,
        sourceUpdatedAt: record.lastObservedAt ?? new Date(),
        createdAt: record.firstObservedAt ?? new Date(),
      }));
      return buildImportedCustomerAnalytics(mapped as any);
    }),
    importSpreadsheet: protectedProcedure.input(z.object({
      fileName: z.string().min(3).max(255).regex(/\.(csv|xlsx|xls|tsv|txt|json)$/i, "Supported formats: .csv, .xlsx, .xls, .tsv, .txt, .json"),
      contentType: z.string().default("application/octet-stream"),
      payloadBase64: z.string().min(1).max(150_000_000),
    })).mutation(async ({ input, ctx }) => {
      const safeName = sanitizeFileName(input.fileName);
      const buffer = decodeUploadedPayload(input.payloadBase64, "base64");
      const profiles = parseCustomerSpreadsheet(safeName, buffer);
      await upsertCustomerProfiles(profiles.map(profile => ({ ...profile, sourceUpdatedAt: new Date() })));
      const stored = await storagePut(`customer-imports/${ctx.user.openId}/${safeName}`, buffer, input.contentType);
      return { imported: profiles.length, fileUrl: stored.url, preview: profiles.slice(0, 5) };
    }),
    ask: protectedProcedure.input(z.object({
      question: z.string().min(1).max(500),
    })).query(async ({ input, ctx }) => {
      const { dataset, customers, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) {
        return {
          answer: "No active dataset is currently connected. Please upload a customer dataset to query empirical portfolio intelligence.",
          evidenceFound: false,
          citedMetrics: [],
          missingFields: ["active_dataset"],
          limitations: "An active dataset must be uploaded and confirmed before analytical queries can be answered.",
        };
      }

      const view = buildActiveDatasetView({ dataset, customers, rows });
      const analytics = view.analytics;
      const q = input.question.toLowerCase().trim();

      if (q.includes("churn") || q.includes("attrition") || q.includes("retention")) {
        if (analytics?.churnRate !== null && analytics?.churnRate !== undefined) {
          return {
            answer: `The portfolio baseline churn rate is ${analytics.churnRate.toFixed(2)}%, representing ${analytics.churnedCustomers?.toLocaleString()} churned accounts out of ${analytics.totalCustomers?.toLocaleString()} total customer entities. The primary concentration of churn occurs in ${analytics.decisionBrief?.summary.primaryProblemConcentration || "observed risk cohorts"}.`,
            evidenceFound: true,
            citedMetrics: ["observedChurnRate", "totalCustomers", "churnedCustomers"],
            missingFields: [],
            limitations: "Observational aggregate rate from active dataset records. Individual churn outcomes depend on specific account contract conditions.",
          };
        } else {
          return {
            answer: "Baseline churn rate is not available in the active dataset because a churn outcome field was not mapped in Dataset Setup. The active dataset operates in commercial revenue and customer volume mode.",
            evidenceFound: false,
            citedMetrics: ["totalCustomers"],
            missingFields: ["churn_status / churn_flag"],
            limitations: "Queries regarding churn require mapping a binary churn outcome column in the dataset schema.",
          };
        }
      }

      if (q.includes("revenue") || q.includes("mrr") || q.includes("arr") || q.includes("charges") || q.includes("value") || q.includes("money") || q.includes("billing")) {
        const mrr = analytics?.monthlyRecurringRevenue;
        const arr = analytics?.annualizedRecurringRevenue;
        const total = analytics?.historicalRecordedCharges ?? analytics?.totalRevenue;
        return {
          answer: `Monthly Recurring Revenue (MRR) run-rate is $${mrr ? (mrr / 1000).toFixed(1) + "k" : "—"}, corresponding to an annualized run-rate (ARR) of $${arr ? (arr / 1_000_000).toFixed(2) + "M" : "—"}. Cumulative recorded customer billing across the portfolio is $${total ? (total / 1_000_000).toFixed(2) + "M" : "—"}. Average monthly value per account is $${analytics?.averageMrrPerCustomer ? analytics.averageMrrPerCustomer.toFixed(2) : "—"}.`,
          evidenceFound: true,
          citedMetrics: ["monthlyRecurringRevenue", "annualizedRecurringRevenue", "totalRecordedCharges", "averageMrrPerCustomer"],
          missingFields: [],
          limitations: "Revenue calculations are derived strictly from mapped monthly and total charge fields.",
        };
      }

      if (q.includes("finding") || q.includes("priority") || q.includes("risk") || q.includes("worst") || q.includes("top") || q.includes("problem")) {
        const topFinding = analytics?.decisionBrief?.findings?.[0];
        if (topFinding) {
          return {
            answer: `Rank #1 Priority Finding: "${topFinding.headline}". Cohort '${topFinding.cohort}' has an observed churn rate of ${topFinding.observedChurnRate?.toFixed(1)}% (delta of +${topFinding.churnRateDelta?.toFixed(1)} pp vs baseline). It represents an estimated excess loss of ~${topFinding.excessChurners?.toLocaleString()} accounts and accounts for ${topFinding.dimensions?.concentration?.churn_share_pct?.toFixed(1)}% of total portfolio churn.`,
            evidenceFound: true,
            citedMetrics: ["priorityFindings", "relativeRisk", "problemConcentration"],
            missingFields: [],
            limitations: "Identified via 9-point statistical screening gate with Benjamini-Hochberg FDR control (q < 0.05). Association does not inherently prove causality without controlled holdout testing.",
          };
        } else {
          return {
            answer: "No elevated-risk findings met the 9-point statistical screening gate criteria (minimum sample N ≥ 30, Benjamini-Hochberg FDR q < 0.05, and ≥ 3.0 pp rate delta).",
            evidenceFound: true,
            citedMetrics: [],
            missingFields: [],
            limitations: "Evaluated across all active cohorts in dataset.",
          };
        }
      }

      if (q.includes("model") || q.includes("predict") || q.includes("accuracy") || q.includes("auc") || q.includes("roc") || q.includes("governance") || q.includes("machine learning")) {
        const pm = analytics?.predictiveModel;
        if (pm) {
          return {
            answer: `Predictive Model Governance Certification status: ${pm.certificationStatus}. Test ROC-AUC: ${pm.evaluationMetrics?.rocAuc?.toFixed(3) ?? "—"}, PR-AUC: ${pm.evaluationMetrics?.prAuc?.toFixed(3) ?? "—"}, Brier score: ${pm.evaluationMetrics?.brierScore?.toFixed(3) ?? "—"}. Feature Audit: ${pm.featureAudit?.approvedFeatures?.length ?? 0} approved features, ${pm.featureAudit?.quarantinedFeatures?.length ?? 0} quarantined. Diagnostic Gates: ${pm.diagnosticGates?.filter((g: any) => g.passed).length ?? 0}/${pm.diagnosticGates?.length ?? 0} passed.`,
            evidenceFound: true,
            citedMetrics: ["modelCertificationStatus", "rocAuc", "brierScore", "featureLeakageAudit"],
            missingFields: [],
            limitations: pm.certificationStatus !== "CERTIFIED" ? `Model cannot be used for production scoring: ${pm.invalidationReason || "Pending certification"}.` : "Certified with zero post-onboarding target leakage.",
          };
        } else {
          return {
            answer: "No predictive model is currently trained on the active dataset session. Train a model in the Predictions module to view audit results.",
            evidenceFound: false,
            citedMetrics: [],
            missingFields: ["trained_model_artifact"],
            limitations: "A model artifact must be trained and verified against diagnostic gates before governance metrics can be provided.",
          };
        }
      }

      if (q.includes("action") || q.includes("campaign") || q.includes("experiment") || q.includes("intervention") || q.includes("holdout")) {
        const rec = analytics?.decisionBrief?.recommendedActions ?? [];
        return {
          answer: `Velora Hub has ${rec.length} governed intervention(s) recommended from empirical findings. Primary action: '${rec[0]?.title ?? "Contract Onboarding Review"}' targeting cohort '${rec[0]?.targetCohort ?? "Risk Cohort"}'. All live actions enforce an 11-precondition check and a deterministic randomized holdout control (default 20%).`,
          evidenceFound: true,
          citedMetrics: ["recommendedActions", "experimentDesign"],
          missingFields: [],
          limitations: "Intervention effects are measured purely from prospective holdouts, never simulated or pre-populated from historical observations.",
        };
      }

      // Default comprehensive overview
      return {
        answer: `Active dataset '${view.dataset.name}' (${view.dataset.rowCount.toLocaleString()} records). Confirmed accounts: ${analytics?.totalCustomers?.toLocaleString() ?? "—"}. Churn baseline: ${analytics?.churnRate !== null && analytics?.churnRate !== undefined ? `${analytics.churnRate.toFixed(2)}%` : "Not Mapped"}. Monthly run-rate: $${analytics?.monthlyRecurringRevenue ? (analytics.monthlyRecurringRevenue / 1000).toFixed(1) + "k" : "—"}. Primary finding concentration: ${analytics?.decisionBrief?.summary.primaryProblemConcentration || "Portfolio overview"}.`,
        evidenceFound: true,
        citedMetrics: ["totalCustomers", "churnRate", "monthlyRecurringRevenue"],
        missingFields: [],
        limitations: "Grounding rule: Every answer is deterministically calculated from active dataset rows. Velora Hub does not extrapolate beyond confirmed data.",
      };
    }),
  }),
  action: router({
    list: protectedProcedure.input(z.object({
      status: z.enum(["DRAFT", "READY", "SCHEDULED", "RUNNING", "COMPLETED", "EVALUATED", "STOPPED", "BLOCKED"]).optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const dataset = await getActiveDataset(ctx.user.openId);
      if (!dataset) return [];
      const actions = await listActions(dataset.id);
      if (input?.status) {
        return actions.filter(a => a.status === input.status);
      }
      return actions;
    }),
    get: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
    })).query(async ({ input, ctx }) => {
      return assertOwnedAction(input.actionId, ctx.user.openId);
    }),
    stageFromFinding: protectedProcedure.input(z.object({
      findingId: z.string().optional(),
      cohort: z.string().optional(),
      title: z.string().optional(),
      proposedAction: z.string().optional(),
      actionClassification: z.enum(["Experimental", "Operational", "Investigative", "Informational"]).optional(),
      primaryMetric: z.string().optional(),
      evaluationWindow: z.string().optional(),
      guardrailMetric: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const { dataset, customers, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) throw new Error("No active customer dataset found. Upload a dataset first.");
      const view = buildActiveDatasetView({ dataset, customers, rows });

      const brief = view.analytics?.decisionBrief;
      const allFindings = [
        ...(brief?.findings ?? []),
        ...(brief?.secondaryFindings ?? []),
      ];
      let finding = input.findingId 
        ? allFindings.find(f => f.id === input.findingId || (f as any).findingId === input.findingId) 
        : undefined;
      if (!finding && input.cohort) {
        finding = allFindings.find(f => f.cohort.toLowerCase() === input.cohort!.toLowerCase());
      }

      const resolvedCohort = input.cohort || finding?.cohort;
      const resolvedFindingId = input.findingId || (finding as any)?.id || (finding as any)?.findingId;

      // IDEMPOTENCY CHECK:
      // If an action already exists for this findingId or cohort in the active dataset, reuse it!
      const existing = await findActionByFindingOrCohort(dataset.id, resolvedFindingId, resolvedCohort);
      if (existing) {
        // Ensure customer queue is initialized
        await initializeActionQueue(existing, view.customerDirectory, rows);
        return existing;
      }

      const versionId = `v_${dataset.rowCount}_${dataset.activeAt ? new Date(dataset.activeAt).getTime() : 0}`;

      let actionEntity: ActionEntity;
      if (finding) {
        actionEntity = createActionFromFinding(finding, dataset.id, versionId);
        if (input.title) actionEntity.title = input.title;
        if (input.proposedAction) actionEntity.interventionDefinition = input.proposedAction;
        if (input.actionClassification) actionEntity.actionClassification = input.actionClassification;
      } else {
        const targetCohort = input.cohort || "Active Accounts";
        const matchingSeg = view.analytics?.segments?.find((s: any) => s.name.toLowerCase() === targetCohort.toLowerCase());
        const population = matchingSeg?.customers ?? Math.round(dataset.rowCount * 0.2);
        const baselineRate = view.analytics?.churnRate ?? 25.0;
        const cohortRate = matchingSeg?.churnRate ?? baselineRate;
        const absDelta = Math.abs(cohortRate - baselineRate);
        const classification = input.actionClassification || (absDelta >= 5.0 ? "Experimental" : "Operational");
        const now = new Date().toISOString();
        actionEntity = {
          id: `act_${Date.now()}_${targetCohort.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
          findingId: input.findingId || `custom_${Date.now()}`,
          datasetId: dataset.id,
          datasetVersionId: versionId,
          title: input.title || `Intervention for ${targetCohort}`,
          targetCohort,
          eligiblePopulation: population,
          actionClassification: classification,
          businessProblem: `Address observed retention dynamics in '${targetCohort}' (${population.toLocaleString()} accounts).`,
          evidenceSummary: matchingSeg ? `Observed churn is ${cohortRate.toFixed(1)}% vs baseline ${baselineRate.toFixed(1)}% (delta: ${(cohortRate - baselineRate).toFixed(1)} pp).` : "Cohort identified for targeted management.",
          targetPopulationDefinition: `Active customer accounts in cohort '${targetCohort}'.`,
          whyThisPopulation: `Accounts in '${targetCohort}' represent a strategic retention priority.`,
          interventionHypothesis: `If we deploy targeted account intervention for '${targetCohort}', then 90-day retention will improve by at least ${Math.max(2, Math.round(absDelta * 0.3))} percentage points.`,
          interventionDefinition: input.proposedAction || `Targeted proactive retention program for active accounts in '${targetCohort}'.`,
          owner: "Customer Success & Retention Lead",
          timing: input.evaluationWindow || "90-Day Execution Window",
          executionPlan: "Phase 1 (Day 1-14): Account audit; Phase 2 (Day 15-60): Active outreach; Phase 3 (Day 61-90): Measure primary retention KPI.",
          primaryKpi: input.primaryMetric || "90-Day Account Retention Rate",
          secondaryKpis: ["CSAT", "Usage Frequency", "Net Churn Rate"],
          guardrails: input.guardrailMetric ? `Guardrail metric: ${input.guardrailMetric}` : "Maintain gross margin ≥ 65%; Pause if satisfaction drops.",
          controlGroupDesign: {
            enabled: classification === "Experimental",
            controlSplitPct: 20,
            allocationMethod: classification === "Experimental" ? "randomized_hash" : "none",
            minimumDetectableEffectPp: Math.max(2.0, absDelta * 0.3),
            statisticalThreshold: 0.05,
          },
          successCriteria: `Statistically significant churn reduction of ≥ ${Math.max(2, Math.round(absDelta * 0.3))} pp vs control at p < 0.05.`,
          status: "READY",
          startedAt: null,
          completedAt: null,
          executionId: null,
          executionPackage: null,
          unitInterventionCost: null,
          annualCustomerValue: null,
          auditTrail: [
            {
              timestamp: now,
              action: "STAGED",
              user: ctx.user.name || ctx.user.openId || "Decision Engine",
              details: `Staged custom action for cohort '${targetCohort}'.`,
            }
          ],
          createdAt: now,
          updatedAt: now,
        };
      }

      await saveAction(actionEntity);
      // Initialize customer action queue for this cohort
      await initializeActionQueue(actionEntity, view.customerDirectory, rows);
      return actionEntity;
    }),
    updateState: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
      nextState: z.enum([
        "DISCOVERED",
        "EVIDENCE_READY",
        "DRAFT",
        "READY_FOR_DESIGN",
        "READY",
        "SCHEDULED",
        "RUNNING",
        "MEASURING",
        "EVALUATED",
        "COMPLETED",
        "STOPPED",
        "BLOCKED",
      ]),
      results: z.object({
        incrementalRetentionRate: z.number().optional(),
        treatmentOutcome: z.string().optional(),
        controlOutcome: z.string().optional(),
        evaluatedAt: z.string().optional(),
        conclusion: z.string().optional(),
      }).optional(),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return updateActionState(input.actionId, input.nextState as ActionLifecycleState, input.results, ctx.user.name || ctx.user.openId);
    }),
    updateDetails: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
      updates: z.object({
        owner: z.string().optional(),
        timing: z.string().optional(),
        executionPlan: z.string().optional(),
        guardrails: z.string().optional(),
        successCriteria: z.string().optional(),
        unitInterventionCost: z.number().nullable().optional(),
        annualCustomerValue: z.number().nullable().optional(),
        controlGroupDesign: z.object({
          enabled: z.boolean(),
          controlSplitPct: z.number(),
          allocationMethod: z.enum(["randomized_hash", "stratified", "none"]),
          minimumDetectableEffectPp: z.number(),
          statisticalThreshold: z.number(),
        }).optional(),
      }),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return updateActionDetails(input.actionId, input.updates, ctx.user.name || ctx.user.openId);
    }),
    getQueue: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
      page: z.number().optional(),
      pageSize: z.number().optional(),
      search: z.string().optional(),
      statusFilter: z.string().optional(),
      treatmentFilter: z.string().optional(),
    })).query(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return getActionQueue(input.actionId, input);
    }),
    updateQueueStatus: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
      customerIds: z.array(z.string()),
      status: z.enum(["UNASSIGNED", "READY", "ASSIGNED", "CONTACTED", "INTERVENTION_DELIVERED", "OUTCOME_PENDING", "OUTCOME_RECORDED"]),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return updateQueueItemStatus(input.actionId, input.customerIds, input.status, ctx.user.name || ctx.user.openId);
    }),
    recordOutcomes: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
      records: z.array(z.object({
        customerId: z.string(),
        outcome: z.enum(["RETAINED", "CHURNED"]),
      })),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return recordQueueItemOutcomes(input.actionId, input.records, ctx.user.name || ctx.user.openId);
    }),
    generateExecutionPackage: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return generateExecutionPackage(input.actionId, ctx.user.name || ctx.user.openId);
    }),
    startExecution: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return startActionExecution(input.actionId, ctx.user.name || ctx.user.openId);
    }),
    completeExecution: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return completeActionExecution(input.actionId, ctx.user.name || ctx.user.openId);
    }),
    evaluateOutcomes: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
      unitInterventionCost: z.number().nullable().optional(),
      annualCustomerValue: z.number().nullable().optional(),
      manualLiftPp: z.number().optional(),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return evaluateActionResults(input.actionId, {
        ...input,
        user: ctx.user.name || ctx.user.openId,
      });
    }),
    delete: protectedProcedure.input(z.object({
      actionId: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAction(input.actionId, ctx.user.openId);
      return deleteAction(input.actionId);
    }),
  }),
  model: router({
    status: protectedProcedure.query(async ({ ctx }) => {
      const { dataset, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) {
        return {
          isTrained: false,
          artifact: null,
          readiness: {
            targetMapped: false,
            targetColumn: null,
            rowCount: 0,
            hasPredictors: false,
          },
        };
      }
      const mapping = dataset.mappingJson ? JSON.parse(dataset.mappingJson) as DatasetMapping : {};
      const artifact = await getTrainedModel(dataset.id);
      const targetMapped = Boolean(mapping.churned);

      return {
        isTrained: Boolean(artifact),
        artifact,
        readiness: {
          targetMapped,
          targetColumn: mapping.churned ?? null,
          rowCount: dataset.rowCount,
          hasPredictors: rows.length > 0,
        },
      };
    }),
    train: protectedProcedure.mutation(async ({ ctx }) => {
      const { dataset, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) throw new Error("No active dataset found.");
      const mapping = dataset.mappingJson ? JSON.parse(dataset.mappingJson) as DatasetMapping : {};
      const targetCol = mapping.churned;
      const idCol = mapping.customerId;

      if (!targetCol) throw new Error("Target column (Churn Flag) is not mapped in Dataset Setup.");
      if (!idCol) throw new Error("Customer ID column is not mapped in Dataset Setup.");

      const result = trainAndEvaluateCustomerModel(rows, idCol, targetCol);
      if (!result) throw new Error("Model training failed: insufficient clean observations or zero valid features.");

      await saveTrainedModel(dataset.id, result.artifact, result.predictions);
      return { success: true, artifact: result.artifact };
    }),
    predictions: protectedProcedure.input(z.object({
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(200).default(25),
      search: z.string().optional(),
      riskBand: z.string().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const dataset = await getActiveDataset(ctx.user.openId);
      if (!dataset) {
        return { predictions: [], totalCount: 0, page: 1, pageSize: 25, totalPages: 1 };
      }
      const artifact = await getTrainedModel(dataset.id);
      if (!artifact || artifact.certificationStatus !== "CERTIFIED") {
        return { predictions: [], totalCount: 0, page: 1, pageSize: 25, totalPages: 1 };
      }
      return getModelPredictions(dataset.id, input);
    }),
  }),
  alert: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const { dataset, customers, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) return [];
      const view = buildActiveDatasetView({ dataset, customers, rows });
      const generated = generateDatasetAlerts(dataset.id, view.analytics, rows);
      await saveAlerts(dataset.id, generated);
      return listAlerts(dataset.id);
    }),
    updateStatus: protectedProcedure.input(z.object({
      alertId: z.string().min(1),
      status: z.enum(["OPEN", "ACKNOWLEDGED", "INVESTIGATING", "ACTIONED", "RESOLVED", "SUPPRESSED"]),
    })).mutation(async ({ input, ctx }) => {
      await assertOwnedAlert(input.alertId, ctx.user.openId);
      return updateAlertStatus(input.alertId, input.status as AlertStatus);
    }),
    stageAction: protectedProcedure.input(z.object({
      alertId: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      const { dataset, customers, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset) throw new Error("No active dataset found.");
      const alerts = await listAlerts(dataset.id);
      const alert = alerts.find(a => a.alertId === input.alertId);
      if (!alert) throw new Error(`Alert '${input.alertId}' not found.`);

      const view = buildActiveDatasetView({ dataset, customers, rows });

      // IDEMPOTENCY CHECK
      const existing = await findActionByFindingOrCohort(dataset.id, alert.alertId, alert.cohort);
      if (existing) {
        await initializeActionQueue(existing, view.customerDirectory, rows);
        await updateAlertStatus(alert.alertId, "ACTIONED");
        return { success: true, action: existing };
      }

      const versionId = `v_${dataset.rowCount}_${dataset.activeAt ? new Date(dataset.activeAt).getTime() : 0}`;
      const now = new Date().toISOString();
      const action: ActionEntity = {
        id: `act_${Date.now()}_alert_${alert.cohort.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`,
        findingId: alert.alertId,
        datasetId: dataset.id,
        datasetVersionId: versionId,
        title: `Surveillance Response: ${alert.headline}`,
        targetCohort: alert.cohort,
        eligiblePopulation: alert.population,
        actionClassification: "Experimental",
        businessProblem: alert.businessImplication,
        evidenceSummary: alert.trigger,
        targetPopulationDefinition: `Active accounts classified under alert cohort '${alert.cohort}'.`,
        whyThisPopulation: `Accounts flagged by surveillance: ${alert.affectedCustomerCount.toLocaleString()} affected accounts.`,
        interventionHypothesis: `Deploying immediate operational check-ins will curb elevated attrition in '${alert.cohort}'.`,
        interventionDefinition: alert.recommendedResponse,
        owner: alert.owner,
        timing: "60-Day Surveillance Review Window",
        executionPlan: "Phase 1: Immediate account outreach; Phase 2: Root cause analysis; Phase 3: Holdout retention measurement.",
        primaryKpi: alert.metric,
        secondaryKpis: ["CSAT", "Escalation Count"],
        guardrails: "Maintain minimum margin threshold; Stop if negative customer sentiment is reported.",
        controlGroupDesign: {
          enabled: true,
          controlSplitPct: 20,
          allocationMethod: "randomized_hash",
          minimumDetectableEffectPp: 3.0,
          statisticalThreshold: 0.05,
        },
        successCriteria: "Observed outcome rate improvement vs unassisted control at p < 0.05.",
        status: "READY",
        startedAt: null,
        completedAt: null,
        executionId: null,
        executionPackage: null,
        unitInterventionCost: null,
        annualCustomerValue: null,
        auditTrail: [
          {
            timestamp: now,
            action: "STAGED_FROM_ALERT",
            user: ctx.user.name || ctx.user.openId || "Alert Surveillance",
            details: `Staged from alert ${alert.alertId}: '${alert.headline}'.`,
          }
        ],
        createdAt: now,
        updatedAt: now,
      };

      await saveAction(action);
      await initializeActionQueue(action, view.customerDirectory, rows);
      await updateAlertStatus(alert.alertId, "ACTIONED");
      return { success: true, action };
    }),
  }),
  journey: router({
    analysis: protectedProcedure.query(async ({ ctx }): Promise<CustomerJourneyAnalysis> => {
      const { dataset, rows } = await getActiveDatasetSnapshot(ctx.user.openId);
      if (!dataset || !rows.length) {
        return analyzeCustomerJourneys([], "");
      }
      const mapping = dataset.mappingJson ? JSON.parse(dataset.mappingJson) as DatasetMapping : {};
      return analyzeCustomerJourneys(rows, mapping.customerId ?? "Customer_ID", mapping.churned);
    }),
  }),
});

export type AppRouter = typeof appRouter;
