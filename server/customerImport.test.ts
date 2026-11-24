import { describe, expect, it } from "vitest";
import { validateCustomerRows } from "./customerImport";

describe("customer spreadsheet row validation", () => {
  it("normalizes a valid customer row and accepts a fractional risk score", () => {
    const result = validateCustomerRows([{ "Customer ID": "CUST-001", Name: "Asha Rao", Segment: "Enterprise", "Risk Score": 0.92, CLV: "₹8,450" }]);
    expect(result).toEqual([expect.objectContaining({ externalId: "CUST-001", name: "Asha Rao", segment: "Enterprise", riskScore: 92, customerLifetimeValue: 8450 })]);
  });

  it("rejects the whole import when a required customer value is invalid", () => {
    expect(() => validateCustomerRows([{ "Customer ID": "CUST-001", Name: "", Segment: "Enterprise", "Risk Score": 130 }])).toThrow(/Import blocked/);
  });
});
