import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function publicContext(): TrpcContext {
  return { user: null, req: {} as TrpcContext["req"], res: {} as TrpcContext["res"] };
}

describe("customer intelligence integration contract", () => {
  it("returns a safe configuration state without exposing integration credentials", async () => {
    const caller = appRouter.createCaller(publicContext());
    const result = await caller.integration.status();
    expect(result).toEqual(expect.objectContaining({ customerDataConfigured: expect.any(Boolean), reportingConfigured: expect.any(Boolean), provider: expect.any(String) }));
    expect(JSON.stringify(result)).not.toContain("TOKEN");
  });
});
