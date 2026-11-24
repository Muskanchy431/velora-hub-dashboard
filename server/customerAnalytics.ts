export type CustomerAnalyticsInput = {
  externalId: string;
  segment: string;
  lifecycleStage: string | null;
  riskScore: number | string;
  customerLifetimeValue: number | string | null;
  primarySignal: string | null;
};

const journeyStages = ["Awareness", "Consideration", "Activation", "Purchase", "Retention"] as const;

function normalized(value: string | null) {
  return (value ?? "").trim().toLowerCase();
}

function stageRank(value: string | null) {
  const index = journeyStages.map(stage => stage.toLowerCase()).indexOf(normalized(value) as (typeof journeyStages)[number]);
  return index;
}

function numberValue(value: number | string | null) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function buildImportedCustomerAnalytics(customers: CustomerAnalyticsInput[]) {
  const totalCustomers = customers.length;
  const totalRevenue = customers.reduce((total, customer) => total + numberValue(customer.customerLifetimeValue), 0);
  const highRiskCustomers = customers.filter(customer => numberValue(customer.riskScore) >= 70).length;

  const segmentGroups = new Map<string, CustomerAnalyticsInput[]>();
  const driverGroups = new Map<string, CustomerAnalyticsInput[]>();
  customers.forEach(customer => {
    const segment = customer.segment.trim() || "Unclassified";
    segmentGroups.set(segment, [...(segmentGroups.get(segment) ?? []), customer]);
    const signal = customer.primarySignal?.trim();
    if (signal) driverGroups.set(signal, [...(driverGroups.get(signal) ?? []), customer]);
  });

  const segments = Array.from(segmentGroups.entries()).map(([name, members]) => {
    const customersCount = members.length;
    const revenue = members.reduce((total, member) => total + numberValue(member.customerLifetimeValue), 0);
    const highRisk = members.filter(member => numberValue(member.riskScore) >= 70).length;
    return {
      name,
      customers: customersCount,
      highRisk,
      highRiskRate: customersCount ? (highRisk / customersCount) * 100 : 0,
      revenue,
      averageRisk: customersCount ? members.reduce((total, member) => total + numberValue(member.riskScore), 0) / customersCount : 0,
    };
  }).sort((a, b) => b.customers - a.customers);

  const validStages = customers.map(customer => stageRank(customer.lifecycleStage)).filter(rank => rank >= 0);
  const journey = {
    hasLifecycleData: validStages.length > 0,
    knownStageCustomers: validStages.length,
    stages: journeyStages.map((name, index) => ({ name, customers: validStages.filter(rank => rank >= index).length })),
  };

  const riskBands = [
    { band: "0–20", min: 0, max: 20 },
    { band: "20–40", min: 20, max: 40 },
    { band: "40–60", min: 40, max: 60 },
    { band: "60–80", min: 60, max: 80 },
    { band: "80–100", min: 80, max: 100 },
  ].map(({ band, min, max }, index) => ({
    band,
    customers: customers.filter(customer => {
      const risk = numberValue(customer.riskScore);
      return index === 0 ? risk >= min && risk <= max : risk > min && risk <= max;
    }).length,
  }));

  const drivers = Array.from(driverGroups.entries()).map(([name, members]) => ({
    name,
    customers: members.length,
    averageRisk: members.reduce((total, member) => total + numberValue(member.riskScore), 0) / members.length,
  })).sort((a, b) => b.averageRisk - a.averageRisk || b.customers - a.customers).slice(0, 6);

  return {
    hasData: totalCustomers > 0,
    totalCustomers,
    totalRevenue,
    highRiskCustomers,
    highRiskRate: totalCustomers ? (highRiskCustomers / totalCustomers) * 100 : 0,
    segments,
    journey,
    predictions: {
      averageRisk: totalCustomers ? customers.reduce((total, customer) => total + numberValue(customer.riskScore), 0) / totalCustomers : 0,
      riskBands,
      drivers,
    },
  };
}
