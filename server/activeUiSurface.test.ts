import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readProjectFile = (relativePath: string) => readFileSync(new URL(`../${relativePath}`, import.meta.url), "utf8");

describe("active routed UI surface", () => {
  it("does not expose an AI Analyst or chat route without a grounded active-dataset implementation", () => {
    const appRoutes = readProjectFile("client/src/App.tsx");
    const navigation = readProjectFile("client/src/components/VeloraShell.tsx");
    const router = readProjectFile("server/routers.ts");
    expect(appRoutes).not.toMatch(/AIChatBox|ComponentShowcase|AI Analyst/i);
    expect(navigation).not.toMatch(/AI Analyst/i);
    expect(router).not.toMatch(/\bai\s*:\s*router/i);
  });
});
