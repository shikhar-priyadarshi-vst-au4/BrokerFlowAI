import { describe, expect, it } from "vitest";
import { chooseAgent, type AssignableAgent } from "@/lib/domain/assignment";
import { can } from "@/lib/domain/permissions";
import { canSendMessage } from "@/lib/domain/consent";

const agent = (id: string, o: Partial<AssignableAgent> = {}): AssignableAgent => ({
  id, isAvailable: true, locations: [], propertyTypes: [], openLeadCount: 0, lastAssignedAt: null, ...o,
});

describe("chooseAgent", () => {
  it("manual leaves the lead unassigned", () => {
    expect(chooseAgent("manual", {}, [agent("a")]).agentId).toBeNull();
  });
  it("round-robin picks the least recently assigned available agent", () => {
    const agents = [
      agent("a", { lastAssignedAt: "2026-01-02T00:00:00Z" }),
      agent("b", { lastAssignedAt: "2026-01-01T00:00:00Z" }),
      agent("c", { lastAssignedAt: null, isAvailable: false }),
    ];
    expect(chooseAgent("round_robin", {}, agents).agentId).toBe("b");
  });
  it("never assigns to unavailable agents", () => {
    const d = chooseAgent("round_robin", {}, [agent("a", { isAvailable: false })]);
    expect(d).toMatchObject({ agentId: null, strategyUsed: "none" });
  });
  it("location strategy matches case-insensitively, then breaks ties by workload", () => {
    const agents = [
      agent("a", { locations: ["Golf Course Road"], openLeadCount: 5 }),
      agent("b", { locations: ["golf course road"], openLeadCount: 2 }),
      agent("c", { locations: ["Sohna Road"], openLeadCount: 0 }),
    ];
    expect(chooseAgent("location", { preferredLocation: "Golf Course Road" }, agents).agentId).toBe("b");
  });
  it("falls back to round-robin when no location/type matches", () => {
    const d = chooseAgent("property_type", { propertyType: "villa" }, [agent("a", { propertyTypes: ["plot"] })]);
    expect(d).toMatchObject({ agentId: "a", strategyUsed: "round_robin" });
  });
  it("availability strategy picks the lightest workload", () => {
    const d = chooseAgent("availability", {}, [agent("a", { openLeadCount: 9 }), agent("b", { openLeadCount: 1 })]);
    expect(d.agentId).toBe("b");
  });
});

describe("permissions", () => {
  it("agents cannot assign, import, export or manage the team", () => {
    for (const a of ["lead.assign", "lead.bulk_assign", "lead.import", "lead.export", "team.invite", "workspace.settings"] as const) {
      expect(can("agent", a)).toBe(false);
    }
    expect(can("agent", "lead.create")).toBe(true);
  });
  it("managers assign and run automation but cannot invite", () => {
    expect(can("manager", "lead.assign")).toBe(true);
    expect(can("manager", "automation.run")).toBe(true);
    expect(can("manager", "team.invite")).toBe(false);
  });
  it("owners can do everything listed; unknown roles nothing", () => {
    expect(can("owner", "team.invite")).toBe(true);
    expect(can(null, "lead.create")).toBe(false);
  });
});

describe("canSendMessage", () => {
  const base = { channel: "whatsapp" as const, consent: "granted" as const, optedOut: false, workspaceChannelEnabled: true, humanApproved: true, requireReview: true };
  it("allows only when everything is in place", () => expect(canSendMessage(base).allowed).toBe(true));
  it.each([
    ["disabled channel", { workspaceChannelEnabled: false }],
    ["opt-out", { optedOut: true }],
    ["unknown consent", { consent: "unknown" as const }],
    ["denied consent", { consent: "denied" as const }],
    ["no human approval", { humanApproved: false }],
  ])("blocks on %s", (_n, patch) => expect(canSendMessage({ ...base, ...patch }).allowed).toBe(false));
});
