import fs from "fs";
import zlib from "zlib";
import superjson from "superjson";
import { transformResult } from "@trpc/server/unstable-core-do-not-import";
import { describe, it, expect, afterEach } from "vitest";
import { createContext } from "./_core/context";
import { ENV } from "./_core/env";
import { appRouter } from "./routers";
import { removeActiveDataset } from "./db";

function makeVisitorRes() {
  const cookies: Array<{ name: string; value: string; options: any }> = [];
  return {
    cookies,
    res: {
      cookie(name: string, value: string, options: any) {
        cookies.push({ name, value, options });
      },
    } as any,
  };
}

describe("Portfolio Readiness, Per-Visitor Isolation & Direct Upload Verification", () => {
  const createdOpenIds = new Set<string>();

  afterEach(async () => {
    for (const openId of createdOpenIds) {
      await removeActiveDataset(openId);
    }
    createdOpenIds.clear();
  });

  it("1. Assigns isolated non-admin visitor workspaces per browser and isolates active datasets", async () => {
    const prevVitest = process.env.VITEST;
    const prevOauth = ENV.oAuthServerUrl;
    delete process.env.VITEST;
    (ENV as any).oAuthServerUrl = "";

    try {
      const resA = makeVisitorRes();
      const ctxA = await createContext({
        req: { headers: {}, protocol: "https" } as any,
        res: resA.res,
      });

      const resB = makeVisitorRes();
      const ctxB = await createContext({
        req: { headers: {}, protocol: "https" } as any,
        res: resB.res,
      });

      expect(ctxA.user).not.toBeNull();
      expect(ctxB.user).not.toBeNull();
      expect(ctxA.user!.openId).toMatch(/^visitor_[a-f0-9]{32}$/);
      expect(ctxB.user!.openId).toMatch(/^visitor_[a-f0-9]{32}$/);
      expect(ctxA.user!.openId).not.toBe(ctxB.user!.openId);
      expect(ctxA.user!.role).toBe("user");
      expect(ctxA.user!.loginMethod).toBe("portfolio-demo");
      expect(resA.cookies[0]?.name).toBe("velora_visitor_id");
      expect(resA.cookies[0]?.options?.httpOnly).toBe(true);
      expect(resA.cookies[0]?.options?.secure).toBe(true);

      createdOpenIds.add(ctxA.user!.openId);
      createdOpenIds.add(ctxB.user!.openId);

      // Reusing cookie keeps same visitor workspace
      const ctxA2 = await createContext({
        req: { headers: { cookie: `velora_visitor_id=${ctxA.user!.openId}` }, protocol: "http" } as any,
        res: makeVisitorRes().res,
      });
      expect(ctxA2.user!.openId).toBe(ctxA.user!.openId);

      const callerA = appRouter.createCaller(ctxA);
      const callerB = appRouter.createCaller(ctxB);

      await callerA.dataset.loadSample({ sampleId: "telco" });
      const activeA = await callerA.dataset.active();
      const activeB = await callerB.dataset.active();

      expect(activeA).not.toBeNull();
      expect(activeB).toBeNull();
    } finally {
      if (prevVitest !== undefined) process.env.VITEST = prevVitest;
      (ENV as any).oAuthServerUrl = prevOauth;
    }
  });

  it("2. Fails closed (user === null) when OAUTH_SERVER_URL is configured and no session cookie is sent", async () => {
    const prevVitest = process.env.VITEST;
    const prevOauth = ENV.oAuthServerUrl;
    delete process.env.VITEST;
    (ENV as any).oAuthServerUrl = "https://auth.example.com";

    try {
      const ctx = await createContext({
        req: { headers: {} } as any,
        res: makeVisitorRes().res,
      });
      expect(ctx.user).toBeNull();
    } finally {
      if (prevVitest !== undefined) process.env.VITEST = prevVitest;
      (ENV as any).oAuthServerUrl = prevOauth;
    }
  });

  it("3. Processes all three bundled /samples/*.csv files through direct upload preview + confirm within serverless size limits", async () => {
    const openId = "visitor_upload_check";
    createdOpenIds.add(openId);

    const caller = appRouter.createCaller({
      req: { headers: {} } as any,
      res: {} as any,
      user: {
        id: 1,
        openId,
        name: "Portfolio Visitor",
        email: null,
        loginMethod: "portfolio-demo",
        role: "user",
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      },
    });

    const cases = [
      {
        file: "./client/public/samples/Telco-Customer-Churn.csv",
        fileName: "Telco-Customer-Churn.csv",
        expectedRows: 7043,
        expectedCustomers: 7043,
        check: (a: any) => {
          expect(a.churnRate).toBeCloseTo(26.54, 2);
          expect(a.monthlyRecurringRevenue).toBeCloseTo(456116.6, 1);
        },
      },
      {
        file: "./client/public/samples/online_retail_II.csv",
        fileName: "online_retail_II.csv",
        expectedRows: 49999,
        expectedCustomers: 1113,
        check: (a: any) => {
          expect(a.monthlyRecurringRevenue).toBeNull();
          expect(a.totalRevenue).toBeCloseTo(969938.05, 1);
        },
      },
      {
        file: "./client/public/samples/bank-additional-full.csv",
        fileName: "bank-additional-full.csv",
        expectedRows: 41188,
        expectedCustomers: 41188,
        check: (a: any) => {
          expect(a.totalRevenue).toBeNull();
          expect(a.churnRate).toBeNull();
        },
      },
    ];

    for (const c of cases) {
      const rawBuf = fs.readFileSync(c.file);
      const compressedBase64 = zlib.gzipSync(rawBuf).toString("base64");
      expect(compressedBase64.length).toBeLessThan(4_200_000);

      const preview = await caller.dataset.preview({
        fileName: c.fileName,
        contentType: "text/csv",
        payloadBase64: compressedBase64,
        payloadEncoding: "gzip-base64",
      });

      expect(preview.rowCount).toBe(c.expectedRows);
      expect(preview.suggestedMapping.customerId).toBeTruthy();

      const confirmed = await caller.dataset.confirm({
        fileName: c.fileName,
        contentType: "text/csv",
        payloadBase64: compressedBase64,
        payloadEncoding: "gzip-base64",
        mapping: preview.suggestedMapping as Record<string, string>,
      });

      expect(confirmed.rowCount).toBe(c.expectedRows);
      expect(confirmed.customerCount).toBe(c.expectedCustomers);

      const analyticsView = await caller.intelligence.activeAnalytics();
      expect(analyticsView).not.toBeNull();
      c.check(analyticsView!.analytics);
    }
  });

  it("4. Handles empty files, malformed JSON, duplicate entity IDs, and missing values safely", async () => {
    const openId = "visitor_edge_cases";
    createdOpenIds.add(openId);

    const caller = appRouter.createCaller({
      req: { headers: {} } as any,
      res: {} as any,
      user: {
        id: 2,
        openId,
        name: "Portfolio Visitor",
        email: null,
        loginMethod: "portfolio-demo",
        role: "user",
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      },
    });

    // Empty CSV
    await expect(
      caller.dataset.preview({
        fileName: "empty.csv",
        payloadBase64: Buffer.from("", "utf-8").toString("base64"),
        payloadEncoding: "base64",
      })
    ).rejects.toThrow();

    // Malformed JSON
    await expect(
      caller.dataset.preview({
        fileName: "broken.json",
        payloadBase64: Buffer.from("{bad json", "utf-8").toString("base64"),
        payloadEncoding: "base64",
      })
    ).rejects.toThrow();

    // Duplicate IDs + missing values should aggregate cleanly without NaN
    const dupCsv = [
      "customer_id,revenue,segment,status",
      "C-001,100.50,Enterprise,Active",
      "C-001,49.50,Enterprise,Active",
      "C-001,,Enterprise,Active",
      ",25.00,SMB,Churned",
    ].join("\n");

    const encoded = Buffer.from(dupCsv, "utf-8").toString("base64");
    const preview = await caller.dataset.preview({
      fileName: "duplicates.csv",
      payloadBase64: encoded,
      payloadEncoding: "base64",
    });

    const confirmed = await caller.dataset.confirm({
      fileName: "duplicates.csv",
      payloadBase64: encoded,
      payloadEncoding: "base64",
      mapping: preview.suggestedMapping as Record<string, string>,
    });

    expect(confirmed.rowCount).toBe(4);
    expect(confirmed.customerCount).toBe(2); // C-001 + collapsed UNIDENTIFIED

    const view = await caller.intelligence.activeAnalytics();
    expect(view!.analytics.totalRevenue).toBeCloseTo(175, 2);
    expect(Number.isNaN(view!.analytics.churnRate ?? 0)).toBe(false);
  });

  it("5. Uploads custom CSV schemas with missing values cleanly and preserves readable superjson errors", async () => {
    const openId = "visitor_custom_csv";
    createdOpenIds.add(openId);

    const caller = appRouter.createCaller({
      req: { headers: {} } as any,
      res: {} as any,
      user: {
        id: 3,
        openId,
        name: "Portfolio Visitor",
        email: null,
        loginMethod: "portfolio-demo",
        role: "user",
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      },
    });

    // Custom CSV with unfamiliar column names + missing value
    const customCsv = [
      "acct_code,full_name,plan_tier,monthly_spend,left_service",
      "CUST-101,Asha Rao,Pro,129.50,No",
      "CUST-102,Devon Lee,Starter,49.00,Yes",
      "CUST-103,Mina Chen,,89.25,No",
    ].join("\n");
    const encodedCustom = Buffer.from(customCsv, "utf-8").toString("base64");

    const preview = await caller.dataset.preview({
      fileName: "custom_accounts.csv",
      payloadBase64: encodedCustom,
      payloadEncoding: "base64",
    });
    expect(preview.rowCount).toBe(3);

    const confirmed = await caller.dataset.confirm({
      fileName: "custom_accounts.csv",
      payloadBase64: encodedCustom,
      payloadEncoding: "base64",
      mapping: {
        customerId: "acct_code",
        name: "full_name",
        segment: "plan_tier",
        revenue: "monthly_spend",
        churned: "left_service",
      },
    });
    expect(confirmed.customerCount).toBe(3);

    const view = await caller.intelligence.activeAnalytics();
    expect(view!.analytics.totalCustomers).toBe(3);
    expect(view!.analytics.totalRevenue).toBeCloseTo(267.75, 2);
    expect(view!.analytics.churnRate).toBeCloseTo(33.33, 1);

    // Header-only CSV and binary-as-CSV must throw explicit readable messages
    await expect(
      caller.dataset.preview({
        fileName: "headers_only.csv",
        payloadBase64: Buffer.from("acct_code,monthly_spend\n", "utf-8").toString("base64"),
        payloadEncoding: "base64",
      })
    ).rejects.toThrow(/does not contain any data rows/i);

    await expect(
      caller.dataset.preview({
        fileName: "binary_fake.csv",
        payloadBase64: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x01, 0x02]).toString("base64"),
        payloadEncoding: "base64",
      })
    ).rejects.toThrow(/binary or unsupported encoding/i);

    // Verify client synthetic superjson error envelope deserializes via tRPC transformResult cleanly
    const syntheticEnvelope = {
      error: superjson.serialize({
        message: "A server error has occurred FUNCTION_INVOCATION_FAILED",
        code: -32603,
        data: { code: "INTERNAL_SERVER_ERROR", httpStatus: 500 },
      }),
    };
    const transformed = transformResult(syntheticEnvelope as any, superjson);
    expect(transformed.ok).toBe(false);
    if (!transformed.ok) {
      expect(transformed.error.error.message).toContain("FUNCTION_INVOCATION_FAILED");
      expect(transformed.error.error.code).toBe(-32603);
    }
  });
});
