/**
 * Seeds ONE clearly-labelled demo workspace with fictional data.
 *   DEMO_PASSWORD=<choose-a-strong-password> NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_ANON_KEY=... \
 *   SUPABASE_SERVICE_ROLE_KEY=... npm run seed
 * Refuses to run against a database that already has a demo workspace. Never commit DEMO_PASSWORD.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { normalizePhone } from "../src/lib/domain/phone";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.DEMO_PASSWORD;
if (!url || !anon || !service || !password) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and DEMO_PASSWORD");
if (password.length < 12) throw new Error("DEMO_PASSWORD must be at least 12 characters");

const admin = createClient(url, service, { auth: { persistSession: false } });
const must = <T>(r: { data: T | null; error: { message: string } | null }, what: string): T => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data as T; };

let seed = 42;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const hoursAhead = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

const PEOPLE = [
  { key: "owner", name: "Demo Owner (Meera Kapoor)", email: "owner@demo.brokerflow.example.test", role: "owner" },
  { key: "manager", name: "Demo Manager (Arjun Malhotra)", email: "manager@demo.brokerflow.example.test", role: "manager" },
  { key: "a1", name: "Demo Agent (Neha Verma)", email: "agent1@demo.brokerflow.example.test", role: "agent", locations: ["Golf Course Extension Road", "Golf Course Road"], types: ["apartment"] },
  { key: "a2", name: "Demo Agent (Rohit Saini)", email: "agent2@demo.brokerflow.example.test", role: "agent", locations: ["Sohna Road", "Sector 82"], types: ["villa", "builder_floor"] },
  { key: "a3", name: "Demo Agent (Pooja Yadav)", email: "agent3@demo.brokerflow.example.test", role: "agent", locations: ["Faridabad", "Greater Faridabad"], types: ["plot", "apartment"] },
] as const;

const LOCATIONS = ["Golf Course Extension Road", "Golf Course Road", "Sohna Road", "Sector 82", "Faridabad", "Greater Faridabad", "Dwarka Expressway"];
const FIRST = ["Aarav", "Vivaan", "Ishaan", "Kabir", "Anaya", "Diya", "Saanvi", "Myra", "Reyansh", "Aditi", "Karan", "Tanvi", "Nikhil", "Sneha", "Varun", "Ritika", "Manav", "Kriti", "Harsh", "Simran"];
const LAST = ["Sharma", "Gupta", "Mehta", "Chauhan", "Bansal", "Tyagi", "Khanna", "Arora", "Rawat", "Bhatia"];
const STATUSES = ["new", "new", "contacted", "contacted", "qualified", "site_visit_scheduled", "site_visit_completed", "negotiation", "won", "lost"] as const;
const TIMELINES = ["immediate", "within_1_month", "within_3_months", "within_6_months", "later", "unknown"] as const;

async function main() {
  const existing = must(await admin.from("workspaces").select("id").eq("is_demo", true).limit(1), "check demo");
  if (existing && existing.length) throw new Error("A demo workspace already exists. Delete it first if you want to re-seed.");

  const ids: Record<string, string> = {};
  for (const p of PEOPLE) {
    const { data, error } = await admin.auth.admin.createUser({ email: p.email, password, email_confirm: true, user_metadata: { full_name: p.name } });
    if (error) throw new Error(`createUser ${p.email}: ${error.message}`);
    ids[p.key] = data.user.id;
  }

  // Owner creates the workspace through the real RPC (exercises the same path as onboarding).
  const ownerClient: SupabaseClient = createClient(url!, anon!, { auth: { persistSession: false } });
  const signIn = await ownerClient.auth.signInWithPassword({ email: PEOPLE[0].email, password: password! });
  if (signIn.error) throw new Error(`owner sign-in: ${signIn.error.message}`);
  const wsId = must(await ownerClient.rpc("create_workspace", { p_name: "Demo Realty (sample data)", p_locations: LOCATIONS }), "create_workspace") as string;
  must(await admin.from("workspaces").update({ is_demo: true, assignment_strategy: "round_robin" }).eq("id", wsId), "mark demo");

  for (const p of PEOPLE.slice(1)) {
    must(await admin.from("workspace_members").insert({ workspace_id: wsId, user_id: ids[p.key], role: p.role, locations: "locations" in p ? p.locations : [], property_types: "types" in p ? p.types : [] }), `member ${p.key}`);
  }
  const sources = must(await admin.from("lead_sources").select("id, name").eq("workspace_id", wsId), "sources") as { id: string; name: string }[];
  const agents = [ids.a1!, ids.a2!, ids.a3!];

  // 15 properties
  const props = Array.from({ length: 15 }, (_, i) => {
    const type = pick(["apartment", "apartment", "villa", "builder_floor", "plot"] as const);
    const bhk = type === "plot" ? null : pick([2, 3, 3, 4] as const);
    const rent = i % 5 === 4;
    return {
      workspace_id: wsId, title: `Demo ${type.replace("_", " ")} ${i + 1}${bhk ? ` · ${bhk} BHK` : ""}`, description: "Fictional demo listing.", property_type: type,
      transaction_type: rent ? "rent" : "buy", location: pick(LOCATIONS), address: `Demo address ${i + 1}`, price: rent ? 25000 + i * 3000 : 6_500_000 + i * 900_000,
      bhk, area_sqft: bhk ? 900 + bhk * 350 : 2000, furnishing: pick(["unfurnished", "semi_furnished", "furnished"] as const), amenities: ["Parking", "Power backup"],
      availability: i === 13 ? "sold" : i === 14 ? "on_hold" : "available", agent_id: pick(agents), is_demo: true,
    };
  });
  must(await admin.from("properties").insert(props), "properties");

  // 36 leads
  const leads = Array.from({ length: 36 }, (_, i) => {
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    const mobile = `+91 9000${String(10000 + i * 37).slice(-5)}0`.replace(/\s/g, "").slice(0, 13);
    const status = STATUSES[i % STATUSES.length]!;
    const contacted = status !== "new";
    const created = hoursAgo(2 + Math.floor(rnd() * 24 * 28));
    const budgetMin = pick([4_500_000, 6_000_000, 8_000_000, 12_000_000]);
    return {
      workspace_id: wsId, customer_name: name, mobile, phone_normalized: normalizePhone(mobile) ?? mobile, email: `lead${i + 1}@example.test`, email_normalized: `lead${i + 1}@example.test`,
      preferred_channel: pick(["phone", "whatsapp", "email"] as const), property_type: pick(["apartment", "apartment", "villa", "builder_floor", "plot"] as const),
      transaction_type: i % 7 === 6 ? "rent" : "buy", preferred_location: pick(LOCATIONS), budget_min: budgetMin, budget_max: Math.round(budgetMin * 1.25), bedrooms: pick([2, 3, 3, 4] as const),
      timeline: pick(TIMELINES), source_id: pick(sources).id, assigned_agent_id: i % 9 === 8 ? null : agents[i % 3],
      status, priority: pick(["low", "medium", "medium", "high", "urgent"] as const), temperature: pick(["hot", "warm", "warm", "cold"] as const),
      last_contacted_at: contacted ? hoursAgo(Math.floor(rnd() * 120)) : null, created_at: created, last_activity_at: created,
      whatsapp_consent: i % 4 === 0 ? "granted" : "unknown", consent_source: i % 4 === 0 ? "Demo website form" : null, consent_at: i % 4 === 0 ? created : null,
      is_demo: true, created_by: ids.manager,
    };
  });
  const inserted = must(await admin.from("leads").insert(leads).select("id, assigned_agent_id, status, customer_name"), "leads") as { id: string; assigned_agent_id: string | null; status: string; customer_name: string }[];

  must(await admin.from("lead_activities").insert(inserted.map((l) => ({ workspace_id: wsId, lead_id: l.id, actor_id: ids.manager, type: "created", summary: "Demo lead created" }))), "activities");
  must(await admin.from("lead_notes").insert(inserted.slice(0, 12).map((l) => ({ workspace_id: wsId, lead_id: l.id, author_id: l.assigned_agent_id ?? ids.manager, body: "Demo note: customer prefers evening calls and wants to see ready-to-move options." }))), "notes");
  must(await admin.from("lead_assignments").insert(inserted.filter((l) => l.assigned_agent_id).map((l) => ({ workspace_id: wsId, lead_id: l.id, to_agent_id: l.assigned_agent_id, assigned_by: ids.manager, strategy: "round_robin", reason: "Demo seed" }))), "assignments");

  // follow-up tasks: overdue, today, upcoming, completed
  const open = inserted.filter((l) => !["won", "lost"].includes(l.status));
  const tasks = open.slice(0, 20).map((l, i) => ({
    workspace_id: wsId, lead_id: l.id, assigned_to: l.assigned_agent_id ?? ids.manager, title: `Follow up with ${l.customer_name}`, task_type: pick(["follow_up_call", "share_property_details", "schedule_site_visit"] as const),
    priority: pick(["medium", "high"] as const), due_at: i % 4 === 0 ? hoursAgo(6 + i) : i % 4 === 1 ? hoursAhead(1 + (i % 6)) : hoursAhead(24 + i * 5), status: "open", created_by: ids.manager,
  }));
  must(await admin.from("follow_up_tasks").insert(tasks), "tasks");
  must(await admin.from("follow_up_tasks").insert(inserted.slice(20, 26).map((l) => ({ workspace_id: wsId, lead_id: l.id, assigned_to: l.assigned_agent_id ?? ids.manager, title: "Initial call", task_type: "initial_call", due_at: hoursAgo(48), status: "completed", completed_at: hoursAgo(47), created_by: ids.manager }))), "completed tasks");
  for (const l of open.slice(0, 20)) {
    const t = tasks.find((x) => x.lead_id === l.id)!;
    await admin.from("leads").update({ next_follow_up_at: t.due_at }).eq("id", l.id);
  }

  // automation history
  must(await admin.from("automation_runs").insert([
    { workspace_id: wsId, workflow_key: "new_lead_received", trigger: "event", status: "success", result: { demo: true }, started_at: hoursAgo(30), finished_at: hoursAgo(30) },
    { workspace_id: wsId, workflow_key: "lead_not_contacted", trigger: "schedule", status: "success", result: { demo: true, eligible: 3, tasks_created: 3 }, started_at: hoursAgo(12), finished_at: hoursAgo(12) },
    { workspace_id: wsId, workflow_key: "follow_up_due", trigger: "schedule", status: "failed", error: "Demo: simulated provider timeout", result: {}, started_at: hoursAgo(5), finished_at: hoursAgo(5) },
  ]), "runs");

  console.log("Seeded demo workspace. Sign in with any of these (password = your DEMO_PASSWORD):");
  PEOPLE.forEach((p) => console.log(`  ${p.role.padEnd(8)} ${p.email}`));
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
