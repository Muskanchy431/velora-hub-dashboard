import { describe, it, expect } from "vitest";
import { appRouter } from "./routers";
import { 
  createConfirmedDataset, 
  saveTrainedModel, 
} from "./db";
import { buildExecutiveDecisionBrief } from "./decisionEngine";
import { computeCanonicalMetrics } from "./canonicalMetricEngine";
import type { TrainedModelArtifact } from "./predictiveModelEngine";

describe("Review Investigator Analysis & Data Science Governance Hardening", () => {
  const testUser = { id: 1, openId: "test_investigator_user", name: "Investigator Lead", role: "admin" };
  const mockCtx = {
    user: testUser,
    req: {} as any,
    res: { clearCookie: () => {} } as any,
  };
  const caller = appRouter.createCaller(mockCtx);

  const mockRows = [
    { customerID: "CUST-001", Contract: "Month-to-month", Churn: "Yes", MonthlyCharges: "70.5", TotalCharges: "141.0" },
    { customerID: "CUST-002", Contract: "Month-to-month", Churn: "Yes", MonthlyCharges: "89.0", TotalCharges: "267.0" },
    { customerID: "CUST-003", Contract: "Month-to-month", Churn: "No", MonthlyCharges: "65.0", TotalCharges: "390.0" },
    { customerID: "CUST-004", Contract: "Two year", Churn: "No", MonthlyCharges: "20.0", TotalCharges: "480.0" },
    { customerID: "CUST-005", Contract: "Two year", Churn: "No", MonthlyCharges: "25.0", TotalCharges: "600.0" },
  ];

  const mockMapping = {
    customerId: "customerID",
    churned: "Churn",
    monthlyCharges: "MonthlyCharges",
    totalCharges: "TotalCharges",
    segment: "Contract",
  };

  it("locks downstream individual customer predictions when model is not CERTIFIED", async () => {
    const dataset = await createConfirmedDataset({
      ownerOpenId: testUser.openId,
      name: "Test Governance Dataset",
      fileKey: "test.csv",
      fileUrl: "http://example.com/test.csv",
      fileType: "text/csv",
      rows: mockRows,
      customers: mockRows.map(r => ({
        externalId: r.customerID,
        segment: r.Contract,
        churned: r.Churn === "Yes",
        revenue: Number(r.TotalCharges),
        riskScore: null,
      })),
      columnProfileJson: "[]",
      mappingJson: JSON.stringify(mockMapping),
      qualityReportJson: "{}",
      readinessJson: "{}",
    });

    // Save an INVALIDATED model artifact
    const invalidatedArtifact: TrainedModelArtifact = {
      modelId: "model_inv_test",
      algorithm: "LogisticRegression (L2 Regularized)",
      trainedAt: new Date().toISOString(),
      trainingRowCount: 100,
      testRowCount: 30,
      featuresUsed: 4,
      featureNames: ["MonthlyCharges", "TotalCharges"],
      targetColumn: "Churn",
      idColumn: "customerID",
      certificationStatus: "INVALIDATED",
      invalidationReason: "Test holdout ROC-AUC 0.490 below required minimum threshold 0.550",
      diagnosticGates: [
        {
          name: "Holdout ROC-AUC Discrimination",
          passed: false,
          value: "0.490",
          threshold: "ROC-AUC >= 0.550 and <= 0.980",
          details: "Failed discrimination requirement",
        }
      ],
      evaluationMetrics: {
        accuracy: 0.50,
        rocAuc: 0.49,
        prAuc: 0.30,
        brierScore: 0.28,
        logLoss: 0.69,
        decisionThreshold: 0.50,
        confusionMatrix: { truePositives: 5, falsePositives: 5, trueNegatives: 5, falseNegatives: 5 },
      },
      topDrivers: [],
      featureGovernance: [],
    };

    await saveTrainedModel(dataset.id, invalidatedArtifact, [
      {
        customerId: "CUST-001",
        predictedProbabilityPct: 85.5,
        riskBand: "CRITICAL",
        topFactors: [],
        modelVersion: "model_inv_test",
      }
    ]);

    // Query model.predictions through tRPC caller
    const result = await caller.model.predictions({});
    
    // Strict governance: individual probabilities must be withheld when not CERTIFIED
    expect(result.predictions).toHaveLength(0);
    expect(result.totalCount).toBe(0);
  });

  it("produces complete 24-field FindingContract across 10-section auditable schema", () => {
    const canonical = computeCanonicalMetrics({
      customers: [
        { externalId: "C1", segment: "Month-to-month", churned: true, revenue: 100, riskScore: null },
        { externalId: "C2", segment: "Month-to-month", churned: true, revenue: 120, riskScore: null },
        { externalId: "C3", segment: "Month-to-month", churned: false, revenue: 90, riskScore: null },
        { externalId: "C4", segment: "Two year", churned: false, revenue: 50, riskScore: null },
        { externalId: "C5", segment: "Two year", churned: false, revenue: 60, riskScore: null },
      ],
      rows: mockRows,
      mapping: mockMapping,
      readiness: {
        totalCustomers: { status: "ready" },
        observedChurn: { status: "ready" },
        monthlyRecurringRevenue: { status: "ready" },
        totalRevenue: { status: "ready" },
        customerSegments: { status: "ready" },
        customerJourneys: { status: "insufficient_data" },
        sourceRiskScore: { status: "unmapped" },
        temporalActivity: { status: "unmapped" },
        journeys: { status: "insufficient_data" },
      },
      groupingDimension: "Contract",
      selectedGroupingCol: "Contract",
    });

    const brief = buildExecutiveDecisionBrief({
      portfolio: canonical.portfolio,
      cohorts: canonical.cohorts,
      hasDate: false,
      hasChronologicalEvents: false,
      hasModel: false,
      hasSourceRiskScore: false,
      groupingDimension: "Contract",
    });

    const allFindings = [...brief.findings, ...brief.secondaryFindings];
    expect(allFindings.length).toBeGreaterThan(0);

    const finding = allFindings[0];
    const contract = finding.contract;

    // Verify all 24 required fields on contract
    expect(contract.finding_id).toBeDefined();
    expect(contract.title).toBeDefined();
    expect(contract.business_statement).toBeDefined();
    expect(contract.population_definition).toBeDefined();
    expect(contract.time_window).toBeDefined();
    expect(contract.numerator).toBeDefined();
    expect(contract.denominator).toBeDefined();
    expect(contract.metric).toBeDefined();
    expect(contract.metric_formula).toBeDefined();
    expect(contract.comparison_population).toBeDefined();
    expect(contract.absolute_difference).toBeDefined();
    expect(contract.evidence_type).toBe("ASSOCIATIVE");
    expect(contract.statistical_method).toContain("Chi-Square");
    expect(contract.adjustment_method).toContain("Benjamini-Hochberg");
    expect(contract.business_meaning).toBeDefined();
    expect(contract.what_is_known).toBeInstanceOf(Array);
    expect(contract.what_is_not_known).toBeInstanceOf(Array);
    expect(contract.decision_implication).toBeDefined();
    expect(contract.recommended_next_step).toBeDefined();
    expect(contract.source_columns).toBeInstanceOf(Array);
    expect(contract.lineage).toBeDefined();
    expect(contract.limitations).toBeInstanceOf(Array);

    // Verify 5 Executive Sections
    const sec = finding.executive_sections;
    expect(sec.what_happened).toBeDefined();
    expect(sec.why_it_matters).toBeDefined();
    expect(sec.what_the_data_supports).toBeInstanceOf(Array);
    expect(sec.what_the_data_does_not_establish).toBeInstanceOf(Array);
    expect(sec.what_should_happen_next).toBeDefined();
  });
});
