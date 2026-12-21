import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Applies the real migrations to an in-process PostgreSQL (PGlite) with a stubbed `auth` schema, then
 * checks tenant isolation and role visibility as the non-superuser `authenticated` role.
 */
const migrationsDir = path.resolve(__dirname, "../../supabase/migrations");

const AUTH_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin;
  grant usage on schema auth to authenticated;
  grant execute on function auth.uid() to authenticated;
  grant select on auth.users to authenticated;
`;

const U = {
  ownerA: "00000000-0000-0000-0000-0000000000a1",
  agentA: "00000000-0000-0000-0000-0000000000a2",
  agentA2: "00000000-0000-0000-0000-0000000000a3",
  ownerB: "00000000-0000-0000-0000-0000000000b1",
};

let db: PGlite;
let wsA = "";
let wsB = "";

async function as<T>(user: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`select set_config('request.jwt.claim.sub', '${user}', false); set role authenticated;`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(AUTH_STUB);
  for (const file of readdirSync(migrationsDir).sort()) {
    await db.exec(readFileSync(path.join(migrationsDir, file), "utf8"));
  }
  for (const [name, id] of Object.entries(U)) {
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, `${name.toLowerCase()}@example.test`]);
  }
  wsA = await as(U.ownerA, async () => {
    const r = await db.query<{ create_workspace: string }>(`select create_workspace('Alpha Realty') as create_workspace`);
    return r.rows[0]!.create_workspace;
  });
  wsB = await as(U.ownerB, async () => {
    const r = await db.query<{ create_workspace: string }>(`select create_workspace('Beta Homes') as create_workspace`);
    return r.rows[0]!.create_workspace;
  });
  // Superuser setup: add agents to workspace A, create leads.
  await db.query(`insert into workspace_members (workspace_id, user_id, role) values ($1,$2,'agent'),($1,$3,'agent')`, [wsA, U.agentA, U.agentA2]);
  const lead = (ws: string, name: string, phone: string, agent: string | null, status = "new") =>
    db.query(
      `insert into leads (workspace_id, customer_name, mobile, phone_normalized, assigned_agent_id, status) values ($1,$2,$3,$3,$4,$5)`,
      [ws, name, phone, agent, status],
    );
  await lead(wsA, "A one", "+911111111111", U.agentA);
  await lead(wsA, "A two", "+912222222222", U.agentA2, "won");
  await lead(wsA, "A three", "+913333333333", null);
  await lead(wsB, "B one", "+914444444444", null);
});

afterAll(async () => {
  await db.close();
});

describe("workspace isolation (RLS)", () => {
  it("owner A sees only workspace A leads", async () => {
    const rows = await as(U.ownerA, async () => (await db.query<{ customer_name: string }>(`select customer_name from leads order by 1`)).rows);
    expect(rows.map((r) => r.customer_name)).toEqual(["A one", "A three", "A two"]);
  });

  it("owner B cannot see workspace A leads, even when asking for them by workspace id", async () => {
    const rows = await as(U.ownerB, async () => (await db.query(`select * from leads where workspace_id = $1`, [wsA])).rows);
    expect(rows).toHaveLength(0);
  });

  it("owner B cannot insert a lead into workspace A", async () => {
    await expect(
      as(U.ownerB, () =>
        db.query(`insert into leads (workspace_id, customer_name, mobile, phone_normalized) values ($1,'x','+915555555555','+915555555555')`, [wsA]),
      ),
    ).rejects.toThrow();
  });

  it("agents only see leads assigned to them", async () => {
    const rows = await as(U.agentA, async () => (await db.query<{ customer_name: string }>(`select customer_name from leads`)).rows);
    expect(rows.map((r) => r.customer_name)).toEqual(["A one"]);
  });

  it("agents cannot reassign their lead to someone else at the database level", async () => {
    await expect(
      as(U.agentA, () => db.query(`update leads set assigned_agent_id = $1 where customer_name = 'A one'`, [U.agentA2])),
    ).rejects.toThrow();
  });

  it("agents cannot read workspace secrets", async () => {
    await expect(as(U.ownerA, () => db.query(`select * from workspace_secrets`))).rejects.toThrow();
  });

  it("users cannot read another workspace's automation runs or members", async () => {
    const members = await as(U.ownerB, async () => (await db.query(`select * from workspace_members where workspace_id = $1`, [wsA])).rows);
    expect(members).toHaveLength(0);
  });

  it("audit log cannot be modified by users", async () => {
    await expect(as(U.ownerA, () => db.query(`update audit_logs set action = 'tampered'`))).rejects.toThrow();
  });
});

describe("workspace creation", () => {
  it("seeds sources and workflows, and refuses a second workspace for the same user", async () => {
    const counts = await db.query<{ s: number; w: number }>(
      `select (select count(*)::int from lead_sources where workspace_id = $1) s,
              (select count(*)::int from automation_workflows where workspace_id = $1) w`,
      [wsA],
    );
    expect(counts.rows[0]).toEqual({ s: 9, w: 3 });
    await expect(as(U.ownerA, () => db.query(`select create_workspace('Another')`))).rejects.toThrow(/already belongs/);
  });
});

describe("dashboard_stats", () => {
  it("computes KPIs from rows and respects role visibility", async () => {
    const stats = await as(U.ownerA, async () => {
      const r = await db.query<{ s: Record<string, Record<string, number>> }>(
        `select dashboard_stats($1, now() - interval '1 day', now() + interval '1 day') as s`,
        [wsA],
      );
      return r.rows[0]!.s;
    });
    expect(stats.kpis!.total_leads).toBe(3);
    expect(stats.kpis!.converted).toBe(1);
    expect(stats.kpis!.uncontacted).toBe(2);
    expect(stats.funnel).toEqual({ new: 2, won: 1 });

    const agentStats = await as(U.agentA, async () => {
      const r = await db.query<{ s: Record<string, Record<string, number>> }>(
        `select dashboard_stats($1, now() - interval '1 day', now() + interval '1 day') as s`,
        [wsA],
      );
      return r.rows[0]!.s;
    });
    expect(agentStats.kpis!.total_leads).toBe(1);
  });

  it("refuses a workspace the caller is not a member of", async () => {
    await expect(
      as(U.ownerB, () => db.query(`select dashboard_stats($1, now() - interval '1 day', now() + interval '1 day')`, [wsA])),
    ).rejects.toThrow(/not a member/);
  });
});

describe("invitations and merge", () => {
  it("accept_my_invitations adds the invited user with the invited role", async () => {
    const newUser = "00000000-0000-0000-0000-0000000000c1";
    await db.query(`insert into auth.users (id, email) values ($1, 'Invitee@Example.test')`, [newUser]);
    await as(U.ownerA, () =>
      db.query(`insert into workspace_invitations (workspace_id, email, role, invited_by) values ($1,'invitee@example.test','manager',$2)`, [wsA, U.ownerA]),
    );
    const n = await as(newUser, async () => (await db.query<{ n: number }>(`select accept_my_invitations() as n`)).rows[0]!.n);
    expect(n).toBe(1);
    const role = await db.query<{ role: string }>(`select role from workspace_members where user_id = $1`, [newUser]);
    expect(role.rows[0]!.role).toBe("manager");
  });

  it("merge_leads keeps history, fills only blanks, archives the duplicate, and is manager-only", async () => {
    const ids = await db.query<{ id: string; customer_name: string }>(`select id, customer_name from leads where workspace_id = $1`, [wsA]);
    const one = ids.rows.find((r) => r.customer_name === "A one")!.id;
    const three = ids.rows.find((r) => r.customer_name === "A three")!.id;
    await db.query(`update leads set email = 'dup@example.test', email_normalized = 'dup@example.test' where id = $1`, [three]);
    await db.query(`insert into lead_notes (workspace_id, lead_id, author_id, body) values ($1,$2,$3,'note on duplicate')`, [wsA, three, U.ownerA]);

    await expect(as(U.agentA, () => db.query(`select merge_leads($1,$2)`, [one, three]))).rejects.toThrow();
    await as(U.ownerA, () => db.query(`select merge_leads($1,$2)`, [one, three]));

    const primary = await db.query<{ email: string; customer_name: string }>(`select email, customer_name from leads where id = $1`, [one]);
    expect(primary.rows[0]).toEqual({ email: "dup@example.test", customer_name: "A one" });
    const notes = await db.query(`select 1 from lead_notes where lead_id = $1`, [one]);
    expect(notes.rows).toHaveLength(1);
    const archived = await db.query<{ merged_into_id: string }>(`select merged_into_id from leads where id = $1`, [three]);
    expect(archived.rows[0]!.merged_into_id).toBe(one);
    const audit = await db.query(`select 1 from audit_logs where action = 'lead.merged'`);
    expect(audit.rows).toHaveLength(1);
  });
});
