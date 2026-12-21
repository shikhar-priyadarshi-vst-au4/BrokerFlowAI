# Tenancy and RLS

Every business table carries a `workspace_id`. A workspace is one brokerage. Isolation is enforced in Postgres, so a bug in application code cannot leak another tenant's rows.

## Roles

| Role | Sees | Typical abilities |
|---|---|---|
| `owner` | All workspace data | Everything, including invites, settings, deleting (archiving) leads |
| `manager` | All leads in the workspace | Assign, bulk assign, merge, import/export, run automations |
| `agent` | **Only leads assigned to them** and the child records of those leads | Create leads, add notes, log contacts, manage own tasks |

The same matrix exists twice, on purpose: `src/lib/domain/permissions.ts` (`can(role, action)`) for friendly UI and early API errors, and RLS policies as the real enforcement.

## RLS helper functions

All are `SECURITY DEFINER` so they can read `workspace_members` without recursive policy evaluation.

| Function | Returns |
|---|---|
| `is_workspace_member(ws)` | caller is an active member |
| `workspace_role(ws)` | caller's role in that workspace |
| `is_manager_or_owner(ws)` | role is manager or owner |
| `is_platform_admin()` | caller has the platform-admin flag |
| `shares_workspace_with(user)` | lets members read teammates' profiles |

## Policy patterns

- **Leads**: managers and owners read everything in the workspace; agents read rows where `assigned_agent_id = auth.uid()`. `WITH CHECK` stops an agent from reassigning a lead to someone else, even via direct API calls.
- **Child tables** (`lead_notes`, `lead_activities`, `follow_up_tasks`, `ai_insights`, ...): visibility is inherited with an `EXISTS` sub-query on `leads`, so they follow the lead's visibility automatically.
- **Secrets tables** (`workspace_secrets`, `integration_secrets`): RLS enabled, **no policies**, so only the service role can read or write.
- **Audit log**: users can insert and read (by role) but not update or delete.

## Server-side workspace resolution

No endpoint trusts a workspace id from the browser. `requirePageContext` and `requireApiContext` (`src/lib/auth/context.ts`) look up the caller's membership row and build a `Ctx` containing `userId`, `role`, `workspaceId`, `timezone` and a **user-scoped** Supabase client. Services also filter by `workspace_id` explicitly as defence in depth.

## Where the service-role key is allowed

1. Public lead webhook (`/api/webhooks/leads`): no user session exists.
2. Signed automation webhook (`/api/automations/webhook`).
3. Writing the hashed intake key, after an owner check.
4. `scripts/seed.ts`.

Everything else uses the user-scoped client so RLS always applies.
