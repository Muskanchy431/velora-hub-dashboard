import { describe, expect, it } from 'vitest';
import { calculateActiveDatasetAnalytics } from './datasetAnalytics';
import { assessDatasetCapability } from './datasetPipeline';

const baseReadiness = {
  customerProfiles: { status: 'ready', reason: '', requiredFields: [] },
  revenue: { status: 'ready', reason: '', requiredFields: [] },
  segments: { status: 'ready', reason: '', requiredFields: [] },
  journeys: { status: 'unavailable', reason: 'Static snapshot', requiredFields: [] },
  observedChurn: { status: 'ready', reason: '', requiredFields: [] },
  predictions: { status: 'limited', reason: 'MODEL REQUIRED', requiredFields: [] },
  risk: { status: 'ready', reason: '', requiredFields: [] },
  alerts: { status: 'unavailable', reason: '', requiredFields: [] },
} as const;

function generateDataset(size: number, churnRate: number, avgCharge: number) {
  const rows: Record<string, unknown>[] = [];
  const customers: any[] = [];
  for (let i = 1; i <= size; i++) {
    const id = "CUST-" + String(i).padStart(5, "0");
    const isChurned = i <= size * churnRate;
    const contract = i % 3 === 0 ? 'Two year' : i % 3 === 1 ? 'Month-to-month' : 'One year';
    const charge = avgCharge + (i % 20);
    rows.push({
      customerId: id,
      contract,
      charges: String(charge),
      churned: isChurned ? 'Yes' : 'No',
    });
    customers.push({
      externalId: id,
      revenue: String(charge),
      riskScore: null, // No source score
      segment: contract,
      churned: isChurned ? 'true' : 'false',
      firstObservedAt: null,
      lastObservedAt: null,
      primarySignal: null,
    });
  }
  return { rows, customers };
}

describe('Data Mutation Test Suite', () => {
  it('dynamically recalculates metrics when churn labels are mutated', () => {
    const baseline = generateDataset(1000, 0.30, 50); // 300 churned
    const mutated = generateDataset(1000, 0.45, 50); // 450 churned

    const mapping = { customerId: 'customerId', contract: 'contract', totalCharges: 'charges', churned: 'churned' };
    const baseAnalytics = calculateActiveDatasetAnalytics({
      customers: baseline.customers,
      rows: baseline.rows,
      mapping,
      readiness: baseReadiness as any,
    });

    const mutatedAnalytics = calculateActiveDatasetAnalytics({
      customers: mutated.customers,
      rows: mutated.rows,
      mapping,
      readiness: baseReadiness as any,
    });

    expect(baseAnalytics.totalCustomers).toBe(1000);
    expect(mutatedAnalytics.totalCustomers).toBe(1000);
    expect(baseAnalytics.churnedCustomers).toBe(300);
    expect(mutatedAnalytics.churnedCustomers).toBe(450);
    expect(baseAnalytics.churnRate).toBe(30.0);
    expect(mutatedAnalytics.churnRate).toBe(45.0);
    expect(baseAnalytics.metrics.observedChurnRate.value).toBe(30.0);
    expect(mutatedAnalytics.metrics.observedChurnRate.value).toBe(45.0);
  });

  it('dynamically recalculates charges when revenue is mutated', () => {
    const baseline = generateDataset(100, 0.20, 50);
    const mutated = generateDataset(100, 0.20, 100);

    const mapping = { customerId: 'customerId', contract: 'contract', totalCharges: 'charges', churned: 'churned' };
    const baseAnalytics = calculateActiveDatasetAnalytics({
      customers: baseline.customers,
      rows: baseline.rows,
      mapping,
      readiness: baseReadiness as any,
    });

    const mutatedAnalytics = calculateActiveDatasetAnalytics({
      customers: mutated.customers,
      rows: mutated.rows,
      mapping,
      readiness: baseReadiness as any,
    });

    expect(baseAnalytics.totalRevenue).toBeLessThan(mutatedAnalytics.totalRevenue!);
    expect(mutatedAnalytics.revenueSemantics).toBe('Recorded Total Charges');
  });

  it('prohibits synthetic fallback scores when source risk column is missing', () => {
    const data = generateDataset(100, 0.30, 50);
    const mapping = { customerId: 'customerId', contract: 'contract', totalCharges: 'charges', churned: 'churned' };
    const analytics = calculateActiveDatasetAnalytics({
      customers: data.customers,
      rows: data.rows,
      mapping,
      readiness: baseReadiness as any,
    });

    // Zero fallback rule
    expect(analytics.hasSourceRiskScore).toBe(false);
    expect(analytics.sourceScore70PlusCustomers).toBe(null);
    expect(analytics.revenueAtRisk).toBe(null);
    expect(analytics.metrics.revenueAtRisk.availability).toBe('MODEL_REQUIRED');
    expect(analytics.metrics.sourceRiskScore70Plus.availability).toBe('UNAVAILABLE');
  });

  it('marks temporal and journey metrics as NOT_COMPUTABLE/UNAVAILABLE when date is absent', () => {
    const data = generateDataset(100, 0.30, 50);
    const mapping = { customerId: 'customerId', contract: 'contract', totalCharges: 'charges', churned: 'churned' };
    const analytics = calculateActiveDatasetAnalytics({
      customers: data.customers,
      rows: data.rows,
      mapping,
      readiness: baseReadiness as any,
    });

    expect(analytics.activeCustomers).toBe(null);
    expect(analytics.newCustomers).toBe(null);
    expect(analytics.metrics.activeCustomers.availability).toBe('NOT_COMPUTABLE');
    expect(analytics.metrics.newCustomers.availability).toBe('NOT_COMPUTABLE');
    expect(analytics.journey.status).toBe('unavailable');
  });
});
