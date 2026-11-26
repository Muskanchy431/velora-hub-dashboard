import fs from "fs";
import zlib from "zlib";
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
});
