import type { Role } from "./constants";

export type Action =
  | "lead.create"
  | "lead.view_all"
  | "lead.assign"
  | "lead.bulk_assign"
  | "lead.merge"
  | "lead.import"
  | "lead.export"
  | "lead.delete"
  | "task.view_team"
  | "team.invite"
  | "team.manage"
  | "workspace.settings"
  | "automation.manage"
  | "automation.run"
  | "audit.view";

const MATRIX: Record<Action, readonly Role[]> = {
  "lead.create": ["owner", "manager", "agent"],
  "lead.view_all": ["owner", "manager"],
  "lead.assign": ["owner", "manager"],
  "lead.bulk_assign": ["owner", "manager"],
  "lead.merge": ["owner", "manager"],
  "lead.import": ["owner", "manager"],
  "lead.export": ["owner", "manager"],
  "lead.delete": ["owner"],
  "task.view_team": ["owner", "manager"],
  "team.invite": ["owner"],
  "team.manage": ["owner"],
  "workspace.settings": ["owner"],
  "automation.manage": ["owner", "manager"],
  "automation.run": ["owner", "manager"],
  "audit.view": ["owner", "manager"],
};

export function can(role: Role | null | undefined, action: Action): boolean {
  return !!role && MATRIX[action].includes(role);
}
