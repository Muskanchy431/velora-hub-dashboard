import crypto from "crypto";
import { parse as parseCookieHeader } from "cookie";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { ENV } from "./env";
import { sdk } from "./sdk";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

const VISITOR_COOKIE_NAME = "velora_visitor_id";
const VISITOR_ID_REGEX = /^visitor_[a-f0-9]{32}$/;

function isHttpsRequest(req: CreateExpressContextOptions["req"]) {
  if (req?.protocol === "https") return true;
  const forwardedProto = req?.headers?.["x-forwarded-proto"];
  if (!forwardedProto) return false;
  const list = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return list.some(p => p.trim().toLowerCase() === "https");
}

function getOrCreateIsolatedDemoVisitor(opts: CreateExpressContextOptions): User {
  const rawCookie = opts.req?.headers?.cookie;
  const parsed = rawCookie ? parseCookieHeader(rawCookie) : {};
  const existing = parsed[VISITOR_COOKIE_NAME];
  let visitorId = existing && VISITOR_ID_REGEX.test(existing) ? existing : "";

  if (!visitorId) {
    visitorId = `visitor_${crypto.randomBytes(16).toString("hex")}`;
    if (typeof opts.res?.cookie === "function") {
      const secure = isHttpsRequest(opts.req);
      opts.res.cookie(VISITOR_COOKIE_NAME, visitorId, {
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure,
        maxAge: 30 * 24 * 60 * 60 * 1000,
      });
    }
  }

  return {
    id: 1,
    openId: visitorId,
    name: "Portfolio Visitor",
    email: null,
    loginMethod: "portfolio-demo",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };
}

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    if (ENV.oAuthServerUrl) {
      // Fail closed when OAuth is configured: never silently elevate unauthenticated visitors.
      user = null;
    } else if (process.env.VITEST) {
      user = {
        id: 1,
        openId: "mock-dev-user",
        name: "Test User",
        email: "test@example.com",
        loginMethod: "test",
        role: "user",
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignedIn: new Date(),
      };
    } else {
      // Public portfolio demo mode: isolate every browser in its own HttpOnly visitor workspace (non-admin).
      user = getOrCreateIsolatedDemoVisitor(opts);
    }
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
