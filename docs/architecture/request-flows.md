# Request flows

## Create a lead (staff)

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as POST /api/leads
  participant S as services/leads
  participant D as Postgres (RLS)
  U->>A: lead JSON
  A->>A: requireApiContext + Zod validate
  A->>S: createLead(ctx, input)
  S->>S: normalise phone and email
  S->>D: duplicate lookup (mobile, alt mobile, email)
  alt duplicates and not confirmed
    S-->>U: 409 DUPLICATE_LEAD with matches
  else
    S->>D: load agents, run assignment strategy
    S->>D: insert lead, activity, assignment, notification
    S-->>U: 201 lead
    S->>S: after(): emit lead.created to n8n (if configured)
  end
```

## Public website enquiry

1. Rate limit per IP and workspace; reject bodies over the size cap.
2. Check `x-workspace-id` and `x-api-key` (SHA-256 hash compared in constant time).
3. Validate with a strict Zod schema (unknown fields rejected) and a honeypot field (`website`, must be empty).
4. Run the same core as staff creation. A **duplicate** becomes a "repeat enquiry" activity on the existing lead.
5. Always answer a generic `202 {"data":{"received":true}}` so the endpoint reveals nothing.

## "Lead not contacted" automation

1. Select open leads never contacted and older than the workspace threshold (`uncontacted_after_hours`).
2. Skip any that already have an open task with key `lead_not_contacted:<leadId>` (a unique partial index guarantees one).
3. Create the follow-up task, flag the lead, notify the assigned agent (notification `dedupe_key`).
4. After **2x the threshold**, also notify managers (if `escalate_to_manager`).
5. Record an `automation_runs` row with counts and any error.

## "Follow-up due" automation

Find open tasks with `due_at <= now` and `due_notified_at is null`, notify once (dedupe key `follow_up_due:<taskId>`), then stamp `due_notified_at`.

## AI insight

```mermaid
flowchart LR
  A[Build LeadContext from DB] --> B[AiProvider]
  B --> C{Zod valid?}
  C -- yes --> D[Store in ai_insights<br/>source = model]
  C -- no / error --> E[Rule-based fallback<br/>source = fallback]
  D --> F[Human applies or dismisses]
  E --> F
```

## n8n signed webhook

n8n sends `POST /api/automations/webhook` with `x-brokerflow-timestamp` and `x-brokerflow-signature = HMAC_SHA256(secret, "<ts>.<raw body>")`. The route rejects timestamps older than 5 minutes, verifies in constant time, then runs the named workflow with the service-role client scoped to the given workspace.
