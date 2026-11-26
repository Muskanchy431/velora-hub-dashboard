import "dotenv/config";
import express from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "./routers";
import { createContext } from "./_core/context";
import { registerOAuthRoutes } from "./_core/oauth";
import { registerStorageProxy } from "./_core/storageProxy";
import { applySecurityHeaders, createApiRateLimiter } from "./_core/security";

const app = express();
applySecurityHeaders(app);
app.use(express.json({ limit: "150mb" }));
app.use(express.urlencoded({ limit: "150mb", extended: true }));

registerStorageProxy(app);
registerOAuthRoutes(app);

app.use(
  "/api/trpc",
  createApiRateLimiter(),
  createExpressMiddleware({
    router: appRouter,
    createContext,
  })
);

export default app;
