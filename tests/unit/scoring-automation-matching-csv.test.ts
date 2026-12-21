import { describe, expect, it } from "vitest";
import { scoreLead, type ScoringInput } from "@/lib/domain/scoring";
import { classifyTask, isUncontactedEligible, uncontactedTaskKey } from "@/lib/domain/automation";
import { matchProperties, type MatchProperty } from "@/lib/domain/matching";
import { csvCell, csvToRecords, parseCsv, toCsv } from "@/lib/domain/csv";

const strong: ScoringInput = {
  hasLocation: true, hasPropertyType: true, hasBedrooms: true, timeline: "within_1_month", budgetMin: 12_000_000, budgetMax: 15_000_000,
  interactionCount: 5, daysSinceLastActivity: 1, hasSiteVisit: true, hasOpenFollowUp: true, hasOverdueFollowUp: false,
};

describe("scoreLead", () => {
  it("scores a well-qualified lead as hot with factor evidence", () => {
    const r = scoreLead(strong);
    expect(r.temperature).toBe("hot");
    expect(r.factors).toHaveLength(5);
    expect(Math.abs(r.factors.reduce((s, f) => s + f.points, 0) - r.score)).toBeLessThanOrEqual(0.5);
  });
  it("scores a bare lead as cold and lists missing information", () => {
    const r = scoreLead({ ...strong, hasLocation: false, hasPropertyType: false, hasBedrooms: false, timeline: "unknown", budgetMin: null, budgetMax: null, interactionCount: 0, daysSinceLastActivity: null, hasSiteVisit: false, hasOpenFollowUp: false });
    expect(r.temperature).toBe("cold");
    expect(r.missingInformation).toEqual(expect.arrayContaining(["budget", "preferred location", "purchase/rental timeline"]));
  });
  it("respects adjustable thresholds and penalises overdue follow-ups", () => {
    expect(scoreLead(strong, undefined, { hot: 101, warm: 100 }).temperature).toBe("cold");
    expect(scoreLead({ ...strong, hasOverdueFollowUp: true }).score).toBeLessThan(scoreLead(strong).score);
  });
});

describe("automation eligibility", () => {
  const now = new Date("2026-03-10T12:00:00Z");
  const lead = { id: "L1", status: "new" as const, created_at: "2026-03-09T10:00:00Z", last_contacted_at: null, assigned_agent_id: "a", archived_at: null };
  it("flags old, never-contacted open leads", () => expect(isUncontactedEligible(lead, now, 24)).toBe(true));
  it("skips young, contacted, closed or archived leads", () => {
    expect(isUncontactedEligible({ ...lead, created_at: "2026-03-10T10:00:00Z" }, now, 24)).toBe(false);
    expect(isUncontactedEligible({ ...lead, last_contacted_at: "2026-03-09T11:00:00Z" }, now, 24)).toBe(false);
    expect(isUncontactedEligible({ ...lead, status: "won" }, now, 24)).toBe(false);
    expect(isUncontactedEligible({ ...lead, archived_at: "2026-03-09T11:00:00Z" }, now, 24)).toBe(false);
  });
  it("uses a stable idempotency key", () => expect(uncontactedTaskKey("L1")).toBe(uncontactedTaskKey("L1")));
  it("classifies tasks in the workspace timezone", () => {
    // 23:00 UTC on the 10th is already the 11th in IST.
    const t = (due_at: string) => classifyTask({ status: "open", due_at }, now, "Asia/Kolkata");
    expect(t("2026-03-10T11:00:00Z")).toBe("overdue");
    expect(t("2026-03-10T13:00:00Z")).toBe("today");
    expect(t("2026-03-10T23:00:00Z")).toBe("upcoming");
    expect(classifyTask({ status: "completed", due_at: "2026-03-01T00:00:00Z" }, now, "Asia/Kolkata")).toBe("completed");
  });
});

describe("matchProperties", () => {
  const p = (o: Partial<MatchProperty>): MatchProperty => ({
    id: "p", transaction_type: "buy", property_type: "apartment", location: "Golf Course Extension Road", price: 13_000_000, bhk: 3, availability: "available", archived_at: null, ...o,
  });
  const lead = { transaction_type: "buy" as const, property_type: "apartment", preferred_location: "golf course extension road", budget_min: 12_000_000, budget_max: 15_000_000, bedrooms: 3 };
  it("matches and explains why", () => {
    const [m] = matchProperties(lead, [p({})]);
    expect(m!.reasons.length).toBeGreaterThanOrEqual(4);
  });
  it("never returns archived or unavailable properties", () => {
    expect(matchProperties(lead, [p({ id: "a", archived_at: "2026-01-01" }), p({ id: "b", availability: "sold" }), p({ id: "c", availability: "on_hold" })])).toEqual([]);
  });
  it("excludes over-budget, wrong BHK, wrong type and wrong transaction", () => {
    expect(matchProperties(lead, [p({ price: 20_000_000 }), p({ bhk: 2 }), p({ property_type: "villa" }), p({ transaction_type: "rent" })])).toEqual([]);
  });
});

describe("csv", () => {
  it("parses quotes, escaped quotes, embedded newlines and CRLF", () => {
    const rows = parseCsv('name,notes\r\n"Rao, A","said ""hi""\nthere"\r\nB,\r\n');
    expect(rows).toEqual([["name", "notes"], ["Rao, A", 'said "hi"\nthere'], ["B", ""]]);
  });
  it("maps headers case-insensitively and reports unknown columns", () => {
    const { records, unknownHeaders } = csvToRecords(parseCsv("Customer Name,Mobile,Weird\nAsha,98100 12345,x"));
    expect(records[0]).toMatchObject({ customer_name: "Asha", mobile: "98100 12345" });
    expect(unknownHeaders).toEqual(["Weird"]);
  });
  it("neutralises formula injection on export", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("+91 98100")).toBe("'+91 98100");
    expect(toCsv(["a"], [["x,y"]])).toBe('a\n"x,y"\n');
  });
});
