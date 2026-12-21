# Database functions (RPCs)

Defined in `supabase/migrations/0003_functions.sql` and called through `supabase.rpc(...)`.

## `create_workspace`

Creates a workspace for the signed-in user (one workspace per user; a second attempt fails). In one transaction it: inserts the workspace with a unique slug, creates its empty `workspace_secrets` row, adds the caller as **owner**, seeds nine lead sources (Website, Phone Call, WhatsApp, Referral, Property Portal, Social Media, Walk-in, CSV Import, Manual Entry), seeds three workflow rows (`new_lead_received`, `lead_not_contacted`, `follow_up_due`) and writes an audit entry. Defaults to the `Asia/Kolkata` time zone. It is `SECURITY DEFINER` because a brand-new user is not yet a member and could not insert under RLS. Used by onboarding and `POST /api/workspaces`.

## `accept_my_invitations`

On sign-in, converts any pending invitations addressed to the caller's email into memberships. Invitations do not send email yet; the invitee must register with the invited address.

## `dashboard_stats`

Returns the whole Overview payload as JSON in one round trip: KPIs, funnel, leads per day, sources, agent table, due/overdue counts and 7-day automation runs. It runs **under the caller's RLS**, so an agent's dashboard automatically covers only their leads. Day boundaries use the workspace time zone. KPI definitions are in [Testing and KPIs](../operations/testing.md#kpi-calculations).

## `merge_leads`

Merges a duplicate (`secondary`) into a `primary` lead:

- moves activities, notes, tasks, site visits, messages, consents, AI insights and assignment history to the primary, and copies property links and tags across,
- fills **only blank** fields on the primary from the secondary,
- archives the secondary and sets `merged_into_id`,
- writes an audit log entry.

It is `SECURITY DEFINER` and performs its own check that the caller is a manager or owner of the same workspace for both leads. It was changed from `SECURITY INVOKER` after the RLS test suite showed notes silently failing to move (no UPDATE policy on notes).
