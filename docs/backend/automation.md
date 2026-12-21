# Automation and n8n

## Workflows

| Key | Status | What it does |
|---|---|---|
| `lead_not_contacted` | ✅ | Creates a task, flags the lead and notifies the agent (then managers after 2x threshold) for leads not contacted within `uncontacted_after_hours` |
| `follow_up_due` | ✅ | Notifies the assignee once when a task becomes due |
| `new_lead_received` | ✅ inline | Runs inside lead creation (duplicate check, assignment, notification, event to n8n) |
| Site-visit reminder, post-visit follow-up, daily summary | ❌ | Not built |

Each workspace gets a row per workflow in `automation_workflows` (`enabled`, `config`). Managers can toggle workflows and **Run now** from the Automation Centre; every run is logged in `automation_runs` with its trigger (`manual`, `schedule`, `event`, `n8n`), status, result and error.

## Idempotency

Re-running must never duplicate work:

- Open tasks have a unique partial index on `automation_key` (`lead_not_contacted:<leadId>`).
- Notifications use `dedupe_key` (`follow_up_due:<taskId>`), and `due_notified_at` is stamped on the task.
- Events carry an `idempotency_key`.

## n8n integration

BrokerFlow works without n8n. When `N8N_BASE_URL` and `N8N_WEBHOOK_SECRET` are set:

- **BrokerFlow to n8n**: `emitToN8n` posts signed events (event name, workspace id, lead id; **no customer PII**) from `after()` so it never slows the user's request.
- **n8n to BrokerFlow**: n8n calls `POST /api/automations/webhook` with `{ "workflow": "lead_not_contacted" }`, signed with HMAC. Add `workspace_id` to target one workspace; without it the workflow runs for every active workspace (up to 500) and the response lists each result.

Two importable workflows are in `n8n/`:

| File | Schedule intent |
|---|---|
| `lead-not-contacted.json` | Cron every 30 minutes, calls `lead_not_contacted` |
| `follow-up-due.json` | Cron every 5 minutes, calls `follow_up_due` |

Set `BROKERFLOW_URL` and `BROKERFLOW_WEBHOOK_SECRET` as n8n environment variables. n8n needs **no database credentials**.

### Signature format

```text
x-brokerflow-timestamp: <unix seconds>
x-brokerflow-signature: hex(HMAC_SHA256(N8N_WEBHOOK_SECRET, "<timestamp>.<raw body>"))
```

Requests older than 5 minutes are rejected, and comparison is constant-time.
