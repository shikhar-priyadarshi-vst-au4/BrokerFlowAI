# Schema reference

27 tables in `supabase/migrations/0001_schema.sql`. All tenant tables carry `workspace_id` and have RLS enabled (`0002_rls.sql`). Entity relationships are in the [ER diagram](../architecture/overview.md#entity-relationship-diagram).

## Identity and tenancy

| Table | Purpose | Key columns |
|---|---|---|
| `user_profiles` | One row per auth user (created by trigger `handle_new_user`) | `full_name`, `email`, `phone`, `is_platform_admin` |
| `workspaces` | A brokerage and its settings | `name`, `slug`, `timezone`, `locations`, `assignment_strategy`, `uncontacted_after_hours`, `escalate_to_manager`, `ai_provider`, `outbound_requires_review`, `is_demo` |
| `workspace_secrets` | Hashed website-form API key | `intake_key_hash`, `intake_key_created_at`. **No policies: service role only** |
| `workspace_members` | User-in-workspace | `role` (owner/manager/agent), `status`, `is_available`, `locations`, `property_types`, `last_assigned_at` |
| `workspace_invitations` | Pending invites | `email`, `role`, `status`, `invited_by`, `accepted_at` |

## Leads

| Table | Purpose | Key columns |
|---|---|---|
| `lead_sources` | Configurable source list | `name`, `is_active` |
| `leads` | The core record | `customer_name`, `mobile`, `phone_normalized`, `email`, `email_normalized`, `alt_phone(_normalized)`, `property_type`, `transaction_type`, `preferred_location`, `budget_min/max`, `bedrooms`, `timeline`, `source_id`, `campaign_name`, `assigned_agent_id`, `status`, `priority`, `temperature`, `next_follow_up_at`, `last_contacted_at`, `last_activity_at`, `flagged_uncontacted_at`, `email_consent`, `whatsapp_consent`, `consent_source`, `consent_at`, `opted_out`, `archived_at`, `merged_into_id` |
| `lead_tags`, `lead_tag_assignments` | Free-form tagging | `name`; join table |
| `lead_activities` | Immutable timeline | `type`, `summary`, `metadata`, `actor_id` |
| `lead_notes` | Agent notes | `body`, `author_id` |
| `lead_assignments` | Assignment history | `from_agent_id`, `to_agent_id`, `strategy`, `reason`, `assigned_by` |

Normalised columns (`phone_normalized`, `email_normalized`) are what duplicate detection compares.

### Enumerated values (from `domain/constants.ts`)

| Field | Values |
|---|---|
| Status | new, contacted, qualified, site_visit_scheduled, site_visit_completed, negotiation, won, lost |
| Temperature | hot, warm, cold |
| Priority | low, medium, high, urgent |
| Property type | apartment, villa, builder_floor, plot, commercial, other |
| Timeline | immediate, within_1_month, within_3_months, within_6_months, later, unknown |
| Task type | initial_call, follow_up_call, share_property_details, schedule_site_visit, post_visit_follow_up, document_collection, negotiation_follow_up, other |
| Assignment strategy | manual, round_robin, location, property_type, availability |
| Consent | unknown, granted, denied |

## Work management

| Table | Purpose | Key columns |
|---|---|---|
| `follow_up_tasks` | Follow-ups | `lead_id`, `assigned_to`, `title`, `due_at`, `priority`, `task_type`, `status`, `automation_key`, `due_notified_at`, `completed_at`. A **unique partial index on open tasks by `automation_key`** prevents duplicate automation tasks |
| `notifications` | In-app notifications | `user_id`, `type`, `title`, `link`, `dedupe_key`, `read_at` |
| `notification_preferences` | Per-user channel preferences | `type`, `in_app`, `email` (no UI yet) |

## Inventory and visits (schema only)

| Table | Purpose |
|---|---|
| `properties` | Listings: `property_type`, `transaction_type`, `location`, `price`, `bhk`, `area_sqft`, `amenities`, `availability` |
| `lead_properties` | Lead-to-property links with a `relation` |
| `site_visits` | `scheduled_at`, `status`, `feedback`, `next_action`, `reminder_sent_at` |

These tables and policies exist and the matching logic is unit-tested, but there is no UI yet.

## Communication and consent

| Table | Purpose |
|---|---|
| `communication_messages` | Message log: `channel`, `direction`, `status`, `provider`, `is_simulated` |
| `message_templates` | Templates with `approved` flag and `provider_template_id` |
| `communication_consents` | Consent history: `channel`, `status`, `source`, `captured_at` |

Sending is not implemented. The consent gate (`canSendMessage`) is.

## Automation, integrations, AI, audit

| Table | Purpose |
|---|---|
| `automation_workflows` | One row per workflow key per workspace: `enabled`, `config`, `last_run_at` |
| `automation_events` | Inbound/outbound events with an `idempotency_key` |
| `automation_runs` | Execution log: `trigger`, `provider`, `status`, `attempts`, `result`, `error` |
| `integration_connections` | Planned third-party connections |
| `integration_secrets` | Planned encrypted credentials. **No policies, currently unused** |
| `ai_insights` | AI output: `kind`, `provider`, `model`, `source`, `input` (snapshot), `output`, `confidence`, `status` |
| `audit_logs` | Administrative actions with `before` / `after` JSON |

## Triggers

| Trigger function | Effect |
|---|---|
| `touch_updated_at` | Maintains `updated_at` |
| `bump_lead_last_activity` | Updates `leads.last_activity_at` when an activity is inserted |
| `handle_new_user` | Creates the `user_profiles` row on sign-up |
