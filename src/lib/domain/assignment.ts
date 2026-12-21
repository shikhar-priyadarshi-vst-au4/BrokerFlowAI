import type { AssignmentStrategy } from "./constants";

export interface AssignableAgent {
  id: string;
  isAvailable: boolean;
  locations: string[];
  propertyTypes: string[];
  openLeadCount: number;
  lastAssignedAt: string | null;
}

export interface AssignmentInput {
  preferredLocation?: string | null;
  propertyType?: string | null;
}

export interface AssignmentDecision {
  agentId: string | null;
  strategyUsed: AssignmentStrategy | "none";
  reason: string;
}

const norm = (v: string) => v.trim().toLowerCase();

function leastRecentlyAssigned(agents: readonly AssignableAgent[]): AssignableAgent | undefined {
  return [...agents].sort((a, b) => {
    const ta = a.lastAssignedAt ? Date.parse(a.lastAssignedAt) : 0;
    const tb = b.lastAssignedAt ? Date.parse(b.lastAssignedAt) : 0;
    return ta - tb || a.id.localeCompare(b.id);
  })[0];
}

function fewestOpenLeads(agents: readonly AssignableAgent[]): AssignableAgent | undefined {
  return [...agents].sort((a, b) => a.openLeadCount - b.openLeadCount || a.id.localeCompare(b.id))[0];
}

/**
 * Chooses an agent. Unavailable agents are never selected automatically. Location and property-type
 * strategies fall back to round-robin among available agents when nobody matches.
 */
export function chooseAgent(
  strategy: AssignmentStrategy,
  lead: AssignmentInput,
  agents: readonly AssignableAgent[],
): AssignmentDecision {
  if (strategy === "manual") return { agentId: null, strategyUsed: "manual", reason: "Manual assignment: left unassigned" };
  const available = agents.filter((a) => a.isAvailable);
  if (available.length === 0) return { agentId: null, strategyUsed: "none", reason: "No available agents" };

  if (strategy === "location" && lead.preferredLocation) {
    const loc = norm(lead.preferredLocation);
    const match = available.filter((a) => a.locations.some((l) => norm(l) === loc));
    const pick = fewestOpenLeads(match);
    if (pick) return { agentId: pick.id, strategyUsed: "location", reason: `Agent covers ${lead.preferredLocation}` };
  }
  if (strategy === "property_type" && lead.propertyType) {
    const t = norm(lead.propertyType);
    const match = available.filter((a) => a.propertyTypes.some((p) => norm(p) === t));
    const pick = fewestOpenLeads(match);
    if (pick) return { agentId: pick.id, strategyUsed: "property_type", reason: `Agent handles ${lead.propertyType}` };
  }
  if (strategy === "availability") {
    const pick = fewestOpenLeads(available)!;
    return { agentId: pick.id, strategyUsed: "availability", reason: "Available agent with the fewest open leads" };
  }
  const pick = leastRecentlyAssigned(available)!;
  const fellBack = strategy === "location" || strategy === "property_type";
  return {
    agentId: pick.id,
    strategyUsed: "round_robin",
    reason: fellBack ? "No agent matched; fell back to round-robin" : "Round-robin: least recently assigned agent",
  };
}
