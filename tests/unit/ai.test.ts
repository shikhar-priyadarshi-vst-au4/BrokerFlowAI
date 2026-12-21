import { describe, expect, it } from "vitest";
import { AiService } from "@/lib/ai/service";
import { MockProvider, createProvider } from "@/lib/ai/providers";
import { describeBudget, formatInr } from "@/lib/ai/heuristics";
import type { AiProvider, LeadContext } from "@/lib/ai/types";

const lead: LeadContext = {
  id: "1", customerName: "Asha Rao", transactionType: "buy", propertyType: "apartment", preferredLocation: "Golf Course Extension Road",
  budgetMin: 12_000_000, budgetMax: 15_000_000, bedrooms: 3, timeline: "within_3_months", status: "contacted", source: "Website",
  createdAt: "2026-03-01T00:00:00Z", lastContactedAt: "2026-03-02T00:00:00Z", notes: [], interactionCount: 2, daysSinceLastActivity: 2,
  hasSiteVisit: false, hasOpenFollowUp: true, hasOverdueFollowUp: false, agentName: "Neha",
};

class Broken implements AiProvider { name = "openai"; model = "x"; async generate(): Promise<string> { throw new Error("503"); } }
class Garbage implements AiProvider { name = "openai"; model = "x"; async generate(): Promise<string> { return '{"temperature":"scorching"}'; } }
class Fenced implements AiProvider {
  name = "openai"; model = "x";
  async generate(): Promise<string> { return '```json\n{"summary":"ok"}\n```'; }
}

describe("AiService", () => {
  it("mock provider returns schema-valid classification labelled as rules", async () => {
    const r = await new AiService(new MockProvider()).classify(lead);
    expect(r.source).toBe("rules");
    expect(["hot", "warm", "cold"]).toContain(r.data.temperature);
    expect(r.data.evidence.length).toBeGreaterThan(0);
    expect(r.data.explanation).toMatch(/not a prediction/i);
  });
  it("falls back to rules when the provider is down", async () => {
    const r = await new AiService(new Broken()).classify(lead);
    expect(r.source).toBe("fallback");
    expect(r.fallbackReason).toBe("503");
    expect(r.data.temperature).toBeDefined();
  });
  it("treats invalid model output as untrusted and falls back", async () => {
    const r = await new AiService(new Garbage()).classify(lead);
    expect(r.source).toBe("fallback");
  });
  it("accepts fenced JSON from a real model", async () => {
    const r = await new AiService(new Fenced()).summarise(lead);
    expect(r).toMatchObject({ source: "model", data: { summary: "ok" } });
  });
  it("summary matches the product example and never invents prices", async () => {
    const r = await new AiService(new MockProvider()).summarise(lead);
    expect(r.data.summary).toContain("₹1.2 crore–₹1.5 crore");
    expect(r.data.summary).toContain("site visit has not yet been scheduled");
  });
  it("drafts are personalised, signed, and contain no pricing claims", async () => {
    const r = await new AiService(new MockProvider()).draftMessage(lead, { purpose: "first_response", channel: "email", agentName: "Neha", businessName: "Alpha Realty" });
    expect(r.data.subject).toBeTruthy();
    expect(r.data.body).toContain("Asha");
    expect(r.data.body).not.toMatch(/₹|price|available now/i);
  });
  it("createProvider defaults to mock without keys", () => {
    expect(createProvider("openai", {}).name).toBe("mock");
    expect(createProvider("gemini", { GEMINI_API_KEY: "k" }).name).toBe("gemini");
  });
  it("formats Indian currency", () => {
    expect(formatInr(7_500_000)).toBe("₹75 lakh");
    expect(describeBudget({ budgetMin: null, budgetMax: 10_000_000 })).toBe("up to ₹1 crore");
  });
});
