-- BrokerFlow AI: core schema. All timestamps are timestamptz (stored as UTC).
-- Every business table carries workspace_id; RLS is defined in 0002_rls.sql.

create table public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text,
  phone text,
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique,
  timezone text not null default 'Asia/Kolkata',
  contact_email text,
  contact_phone text,
  locations text[] not null default '{}',
  is_active boolean not null default true,
  assignment_strategy text not null default 'round_robin'
    check (assignment_strategy in ('manual', 'round_robin', 'location', 'property_type', 'availability')),
  uncontacted_after_hours integer not null default 24 check (uncontacted_after_hours between 1 and 720),
  escalate_to_manager boolean not null default true,
  ai_provider text not null default 'mock' check (ai_provider in ('mock', 'openai', 'gemini')),
  outbound_requires_review boolean not null default true,
  is_demo boolean not null default false,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Secrets live in tables with NO policies for end users: only the service role can read them.
create table public.workspace_secrets (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  intake_key_hash text,
  intake_key_created_at timestamptz
);

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'agent')),
  status text not null default 'active' check (status in ('active', 'disabled')),
  is_available boolean not null default true,
  locations text[] not null default '{}',
  property_types text[] not null default '{}',
  last_assigned_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members (user_id);

create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  email text not null,
  role text not null check (role in ('manager', 'agent')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  invited_by uuid references public.user_profiles (id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);
create unique index workspace_invitations_pending_uq
  on public.workspace_invitations (workspace_id, lower(email)) where status = 'pending';

create table public.lead_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (workspace_id, name)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  customer_name text not null,
  mobile text not null,
  phone_normalized text not null,
  email text,
  email_normalized text,
  alt_phone text,
  alt_phone_normalized text,
  preferred_channel text not null default 'phone' check (preferred_channel in ('phone', 'whatsapp', 'email')),

  property_type text check (property_type in ('apartment', 'villa', 'builder_floor', 'plot', 'commercial', 'other')),
  transaction_type text not null default 'buy' check (transaction_type in ('buy', 'rent')),
  preferred_location text,
  budget_min numeric(14, 2) check (budget_min is null or budget_min >= 0),
  budget_max numeric(14, 2) check (budget_max is null or budget_max >= 0),
  bedrooms smallint check (bedrooms is null or bedrooms between 0 and 20),
  property_preferences text,
  timeline text not null default 'unknown'
    check (timeline in ('immediate', 'within_1_month', 'within_3_months', 'within_6_months', 'later', 'unknown')),
  additional_requirements text,

  source_id uuid references public.lead_sources (id) on delete set null,
  campaign_name text,
  assigned_agent_id uuid references public.user_profiles (id) on delete set null,
  status text not null default 'new' check (status in (
    'new', 'contacted', 'qualified', 'site_visit_scheduled', 'site_visit_completed', 'negotiation', 'won', 'lost')),
  lost_reason text,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  temperature text not null default 'warm' check (temperature in ('hot', 'warm', 'cold')),
  next_follow_up_at timestamptz,
  last_contacted_at timestamptz,
  last_activity_at timestamptz,
  flagged_uncontacted_at timestamptz,

  email_consent text not null default 'unknown' check (email_consent in ('unknown', 'granted', 'denied')),
  whatsapp_consent text not null default 'unknown' check (whatsapp_consent in ('unknown', 'granted', 'denied')),
  consent_source text,
  consent_at timestamptz,
  opted_out boolean not null default false,

  is_demo boolean not null default false,
  archived_at timestamptz,
  merged_into_id uuid references public.leads (id),
  created_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (budget_max is null or budget_min is null or budget_max >= budget_min)
);
create index leads_ws_created_idx on public.leads (workspace_id, created_at desc);
create index leads_ws_status_idx on public.leads (workspace_id, status);
create index leads_ws_agent_idx on public.leads (workspace_id, assigned_agent_id);
create index leads_ws_source_idx on public.leads (workspace_id, source_id);
create index leads_ws_phone_idx on public.leads (workspace_id, phone_normalized);
create index leads_ws_email_idx on public.leads (workspace_id, email_normalized) where email_normalized is not null;
create index leads_ws_followup_idx on public.leads (workspace_id, next_follow_up_at) where next_follow_up_at is not null;

create table public.lead_tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  unique (workspace_id, name)
);
create table public.lead_tag_assignments (
  lead_id uuid not null references public.leads (id) on delete cascade,
  tag_id uuid not null references public.lead_tags (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  primary key (lead_id, tag_id)
);

create table public.lead_activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  actor_id uuid references public.user_profiles (id) on delete set null,
  type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index lead_activities_lead_idx on public.lead_activities (lead_id, created_at desc);
create index lead_activities_ws_idx on public.lead_activities (workspace_id, created_at desc);

create table public.lead_notes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  author_id uuid references public.user_profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index lead_notes_lead_idx on public.lead_notes (lead_id, created_at desc);

create table public.lead_assignments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  from_agent_id uuid references public.user_profiles (id) on delete set null,
  to_agent_id uuid references public.user_profiles (id) on delete set null,
  assigned_by uuid references public.user_profiles (id) on delete set null,
  strategy text not null default 'manual',
  reason text,
  created_at timestamptz not null default now()
);
create index lead_assignments_lead_idx on public.lead_assignments (lead_id, created_at desc);

create table public.follow_up_tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  assigned_to uuid references public.user_profiles (id) on delete set null,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  due_at timestamptz not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high', 'urgent')),
  task_type text not null default 'other' check (task_type in (
    'initial_call', 'follow_up_call', 'share_property_details', 'schedule_site_visit',
    'post_visit_follow_up', 'document_collection', 'negotiation_follow_up', 'other')),
  status text not null default 'open' check (status in ('open', 'completed', 'cancelled')),
  automation_key text,
  due_notified_at timestamptz,
  created_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index follow_up_tasks_assignee_idx on public.follow_up_tasks (workspace_id, assigned_to, status, due_at);
create index follow_up_tasks_lead_idx on public.follow_up_tasks (lead_id);
-- Idempotency: an automation can never hold two OPEN tasks with the same key.
create unique index follow_up_tasks_open_automation_uq
  on public.follow_up_tasks (workspace_id, automation_key) where status = 'open' and automation_key is not null;

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  description text,
  property_type text not null check (property_type in ('apartment', 'villa', 'builder_floor', 'plot', 'commercial', 'other')),
  transaction_type text not null default 'buy' check (transaction_type in ('buy', 'rent')),
  location text not null,
  address text,
  price numeric(14, 2) not null check (price >= 0),
  bhk smallint,
  area_sqft numeric(10, 2),
  furnishing text check (furnishing in ('unfurnished', 'semi_furnished', 'furnished')),
  amenities text[] not null default '{}',
  availability text not null default 'available' check (availability in ('available', 'on_hold', 'sold', 'rented')),
  image_urls text[] not null default '{}',
  agent_id uuid references public.user_profiles (id) on delete set null,
  is_demo boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index properties_ws_idx on public.properties (workspace_id, availability) where archived_at is null;

create table public.lead_properties (
  lead_id uuid not null references public.leads (id) on delete cascade,
  property_id uuid not null references public.properties (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  relation text not null default 'suggested' check (relation in ('suggested', 'shared', 'visited')),
  created_at timestamptz not null default now(),
  primary key (lead_id, property_id)
);

create table public.site_visits (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  property_id uuid references public.properties (id) on delete set null,
  agent_id uuid references public.user_profiles (id) on delete set null,
  scheduled_at timestamptz not null,
  meeting_location text,
  customer_contact text,
  status text not null default 'scheduled' check (status in (
    'scheduled', 'confirmed', 'completed', 'rescheduled', 'cancelled', 'no_show')),
  notes text,
  feedback text,
  next_action text,
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index site_visits_ws_idx on public.site_visits (workspace_id, scheduled_at);

create table public.communication_messages (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp', 'sms', 'call', 'note')),
  direction text not null check (direction in ('outbound', 'inbound')),
  status text not null default 'draft' check (status in ('draft', 'queued', 'sent', 'delivered', 'failed', 'received')),
  subject text,
  body text not null,
  provider text,
  provider_message_id text,
  is_simulated boolean not null default false,
  created_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index communication_messages_lead_idx on public.communication_messages (lead_id, created_at desc);

create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  channel text not null check (channel in ('email', 'whatsapp')),
  purpose text not null,
  subject text,
  body text not null,
  provider_template_id text,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.communication_consents (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  channel text not null check (channel in ('email', 'whatsapp')),
  status text not null check (status in ('granted', 'denied', 'withdrawn')),
  source text,
  captured_at timestamptz not null default now(),
  recorded_by uuid references public.user_profiles (id) on delete set null
);

create table public.notification_preferences (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  type text not null,
  in_app boolean not null default true,
  email boolean not null default false,
  primary key (workspace_id, user_id, type)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  type text not null,
  title text not null,
  body text,
  link text,
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, read_at, created_at desc);
create unique index notifications_dedupe_uq on public.notifications (user_id, dedupe_key) where dedupe_key is not null;

create table public.automation_workflows (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  key text not null,
  name text not null,
  description text not null default '',
  enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  last_run_at timestamptz,
  unique (workspace_id, key)
);

create table public.automation_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  workflow_key text not null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text,
  created_at timestamptz not null default now()
);
create unique index automation_events_idem_uq on public.automation_events (workspace_id, idempotency_key)
  where idempotency_key is not null;

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  workflow_key text not null,
  event_id uuid references public.automation_events (id) on delete set null,
  trigger text not null default 'manual' check (trigger in ('manual', 'schedule', 'event', 'n8n')),
  provider text not null default 'local' check (provider in ('local', 'n8n')),
  status text not null default 'pending' check (status in ('pending', 'running', 'success', 'failed', 'skipped')),
  attempts integer not null default 1,
  result jsonb not null default '{}'::jsonb,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index automation_runs_ws_idx on public.automation_runs (workspace_id, started_at desc);

create table public.integration_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  provider text not null,
  status text not null default 'disconnected' check (status in ('connected', 'disconnected', 'error')),
  config jsonb not null default '{}'::jsonb, -- non-secret settings only
  created_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, provider)
);
create table public.integration_secrets (
  connection_id uuid primary key references public.integration_connections (id) on delete cascade,
  credentials_encrypted text not null
);

create table public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  lead_id uuid not null references public.leads (id) on delete cascade,
  kind text not null check (kind in ('classification', 'summary', 'next_action', 'draft_message')),
  provider text not null,
  model text,
  source text not null check (source in ('model', 'rules', 'fallback')),
  input jsonb not null default '{}'::jsonb,
  output jsonb not null default '{}'::jsonb,
  confidence numeric(4, 3),
  status text not null default 'suggested' check (status in ('suggested', 'applied', 'dismissed')),
  created_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index ai_insights_lead_idx on public.ai_insights (lead_id, created_at desc);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete cascade,
  actor_id uuid references public.user_profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_ws_idx on public.audit_logs (workspace_id, created_at desc);

-- ------------------------------------------------------------------ triggers
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger leads_touch before update on public.leads for each row execute function public.touch_updated_at();
create trigger workspaces_touch before update on public.workspaces for each row execute function public.touch_updated_at();
create trigger properties_touch before update on public.properties for each row execute function public.touch_updated_at();
create trigger site_visits_touch before update on public.site_visits for each row execute function public.touch_updated_at();
create trigger user_profiles_touch before update on public.user_profiles for each row execute function public.touch_updated_at();

-- Any activity bumps the lead's last_activity_at.
create function public.bump_lead_last_activity() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.leads set last_activity_at = new.created_at where id = new.lead_id;
  return new;
end $$;
create trigger lead_activities_bump after insert on public.lead_activities
  for each row execute function public.bump_lead_last_activity();

-- Profile row for every new auth user.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
