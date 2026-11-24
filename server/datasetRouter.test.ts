import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function authenticatedContext(): TrpcContext {
  return {
    user: { id: 1, openId: "dataset-test-user", name: "Dataset Tester", email: null, loginMethod: "manus", role: "admin", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: {} as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("dataset.confirm mapping validation", () => {
  it("rejects a confirmed mapping that refers to a source column that does not exist", async () => {
    const caller = appRouter.createCaller(authenticatedContext());
    const payloadBase64 = Buffer.from("customer_id,customer_name\nC-001,Asha Rao").toString("base64");
    await expect(caller.dataset.confirm({
      fileName: "customers.csv",
      contentType: "text/csv",
      payloadBase64,
      mapping: { customerId: "not_a_source_column" },
    })).rejects.toThrow("not found");
  });
});
