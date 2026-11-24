import type { Dataset, DatasetCustomerProfile } from "../drizzle/schema";
import { calculateActiveDatasetAnalytics } from "./datasetAnalytics";
import type { DatasetMapping, ReadinessReport } from "./datasetPipeline";

// Analytical and view cache keyed by datasetId and timestamp/hash
const analyticsMemoryCache = new Map<string, any>();

export function clearAnalyticsCache(datasetId?: number | string) {
  if (datasetId !== undefined) {
    const prefix = `${datasetId}:`;
    for (const key of Array.from(analyticsMemoryCache.keys())) {
      if (key.startsWith(prefix)) {
        analyticsMemoryCache.delete(key);
      }
    }
  } else {
    analyticsMemoryCache.clear();
  }
}

export function buildActiveDatasetView({ 
  dataset, 
  customers, 
  rows 
}: { 
  dataset: Dataset; 
  customers: DatasetCustomerProfile[]; 
  rows: Record<string, unknown>[] 
}) {
  const cacheKey = `${dataset.id}:${dataset.rowCount}:${dataset.activeAt ? new Date(dataset.activeAt).getTime() : 0}`;
  const cached = analyticsMemoryCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const mapping = dataset.mappingJson ? JSON.parse(dataset.mappingJson) as DatasetMapping : {};
  const readiness = dataset.readinessJson ? JSON.parse(dataset.readinessJson) as ReadinessReport : {} as ReadinessReport;

  // PERFORMANCE OPTIMIZATION (O(1) Map Index):
  // Eliminates O(N^2) rows.find() inside customers.map() which scanned 400M items for 20k rows.
  const idCol = mapping.customerId ?? "";
  const rowMap = new Map<string, Record<string, unknown>>();
  if (idCol && rows.length > 0) {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const idVal = row[idCol];
      if (idVal !== undefined && idVal !== null) {
        const id = String(idVal).trim();
        if (id && !rowMap.has(id)) {
          rowMap.set(id, row);
        }
      }
    }
  }

  const customerDirectory = [...customers]
    .sort((left, right) => Number(right.revenue ?? 0) - Number(left.revenue ?? 0))
    .map(customer => {
      const sourceRow = idCol ? rowMap.get(customer.externalId) : undefined;
      const value = (field: keyof DatasetMapping) => 
        mapping[field] && sourceRow ? String(sourceRow[mapping[field]!] ?? "").trim() || null : null;

      return {
        ...customer,
        revenue: customer.revenue === null ? null : Number(customer.revenue),
        riskScore: customer.riskScore === null ? null : Number(customer.riskScore),
        attributes: sourceRow ? { ...sourceRow } : {},
        evidence: {
          contract: value("contract") ?? (sourceRow ? String(sourceRow["Contract_Type"] ?? "") : null),
          tenure: value("tenure") ?? (sourceRow ? String(sourceRow["Tenure_Months"] ?? "") : null),
          monthlyCharges: value("monthlyCharges") ?? (sourceRow ? String(sourceRow["Monthly_Recurring_Revenue"] ?? "") : null),
          totalCharges: value("totalCharges") ?? (sourceRow ? String(sourceRow["Total_Charges"] ?? "") : null),
          churn: value("churned") ?? (sourceRow ? String(sourceRow["Churn_Flag"] ?? "") : null),
          region: sourceRow ? String(sourceRow["Region"] ?? "") : null,
          segment: sourceRow ? String(sourceRow["Customer_Segment"] ?? "") : null,
          plan: sourceRow ? String(sourceRow["Plan"] ?? "") : null,
          acquisitionChannel: sourceRow ? String(sourceRow["Acquisition_Channel"] ?? "") : null,
          primaryProduct: sourceRow ? String(sourceRow["Primary_Product"] ?? "") : null,
          monthlyActiveDays: sourceRow ? String(sourceRow["Monthly_Active_Days"] ?? "") : null,
          monthlyUsageUnits: sourceRow ? String(sourceRow["Monthly_Usage_Units"] ?? "") : null,
          supportTickets90d: sourceRow ? String(sourceRow["Support_Tickets_90d"] ?? "") : null,
          escalations90d: sourceRow ? String(sourceRow["Escalations_90d"] ?? "") : null,
          csat: sourceRow ? String(sourceRow["CSAT"] ?? "") : null,
          signupDate: sourceRow ? String(sourceRow["Signup_Date"] ?? "") : null,
          onboardingDate: sourceRow ? String(sourceRow["Onboarding_Date"] ?? "") : null,
          firstValueDate: sourceRow ? String(sourceRow["First_Value_Date"] ?? "") : null,
          customerStatus: sourceRow ? String(sourceRow["Customer_Status"] ?? "") : null,
          historicalExperimentGroup: sourceRow ? String(sourceRow["Historical_Experiment_Group"] ?? "") : null,
          historicalInterventionType: sourceRow ? String(sourceRow["Historical_Intervention_Type"] ?? "") : null,
          historicalPost90dRetained: sourceRow ? String(sourceRow["Historical_Post_90d_Retained"] ?? "") : null,
        },
      };
    });

  // Materialized analytics and view caching
  const analytics = calculateActiveDatasetAnalytics({ customers, rows, mapping, readiness });

  const view = {
    dataset: { 
      id: dataset.id, 
      name: dataset.name, 
      rowCount: dataset.rowCount, 
      activeAt: dataset.activeAt, 
      mapping, 
      readiness 
    },
    analytics,
    customerDirectory,
  };
  analyticsMemoryCache.set(cacheKey, view);
  return view;
}

