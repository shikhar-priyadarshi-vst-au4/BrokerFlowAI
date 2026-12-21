-- Row Level Security. Helper functions are SECURITY DEFINER so policies never recurse into RLS.

create function public.is_workspace_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = ws and user_id = auth.uid() and status = 'active'
  )
$$;

create function public.workspace_role(ws uuid) returns text
language sql stable security definer set search_path = public as $$
  select role from public.workspace_members
  where workspace_id = ws and user_id = auth.uid() and status = 'active'
$$;

create function public.is_manager_or_owner(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.workspace_role(ws) in ('owner', 'manager'), false)
$$;

create function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_platform_admin from public.user_profiles where id = auth.uid()), false)
$$;

create function public.shares_workspace_with(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members a
    join public.workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = auth.uid() and b.user_id = other and a.status = 'active'
  )
$$;

-- Enable RLS everywhere.
alter table public.user_profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_secrets enable row level security;
alter table public.workspace_members enable row level security;
alter table public.workspace_invitations enable row level security;
alter table public.lead_sources enable row level security;
alter table public.leads enable row level security;
alter table public.lead_tags enable row level security;
alter table public.lead_tag_assignments enable row level security;
alter table public.lead_activities enable row level security;
alter table public.lead_notes enable row level security;
alter table public.lead_assignments enable row level security;
alter table public.follow_up_tasks enable row level security;
alter table public.properties enable row level security;
alter table public.lead_properties enable row level security;
alter table public.site_visits enable row level security;
alter table public.communication_messages enable row level security;
alter table public.message_templates enable row level security;
alter table public.communication_consents enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notifications enable row level security;
alter table public.automation_workflows enable row level security;
alter table public.automation_events enable row level security;
alter table public.automation_runs enable row level security;
alter table public.integration_connections enable row level security;
alter table public.integration_secrets enable row level security;
alter table public.ai_insights enable row level security;
alter table public.audit_logs enable row level security;

-- workspace_secrets and integration_secrets: RLS on, no policies => unreadable except by service role.

-- user_profiles
create policy profiles_select on public.user_profiles for select
  using (id = auth.uid() or public.shares_workspace_with(id));
create policy profiles_update_self on public.user_profiles for update
  using (id = auth.uid()) with check (id = auth.uid() and is_platform_admin = (select p.is_platform_admin from public.user_profiles p where p.id = auth.uid()));

-- workspaces (creation only through create_workspace())
create policy workspaces_select on public.workspaces for select
  using (public.is_workspace_member(id) or public.is_platform_admin());
create policy workspaces_update on public.workspaces for update
  using (public.workspace_role(id) = 'owner' or public.is_platform_admin())
  with check (public.workspace_role(id) = 'owner' or public.is_platform_admin());

-- workspace_members
create policy members_select on public.workspace_members for select using (public.is_workspace_member(workspace_id));
create policy members_insert on public.workspace_members for insert with check (public.workspace_role(workspace_id) = 'owner');
create policy members_update on public.workspace_members for update
  using (public.workspace_role(workspace_id) = 'owner') with check (public.workspace_role(workspace_id) = 'owner');
create policy members_delete on public.workspace_members for delete using (public.workspace_role(workspace_id) = 'owner');

-- invitations
create policy invitations_select on public.workspace_invitations for select using (public.is_manager_or_owner(workspace_id));
create policy invitations_insert on public.workspace_invitations for insert
  with check (public.workspace_role(workspace_id) = 'owner' and invited_by = auth.uid());
create policy invitations_update on public.workspace_invitations for update
  using (public.workspace_role(workspace_id) = 'owner') with check (public.workspace_role(workspace_id) = 'owner');

-- Reference data: members read, managers write
create policy sources_select on public.lead_sources for select using (public.is_workspace_member(workspace_id));
create policy sources_write on public.lead_sources for all
  using (public.is_manager_or_owner(workspace_id)) with check (public.is_manager_or_owner(workspace_id));
create policy tags_select on public.lead_tags for select using (public.is_workspace_member(workspace_id));
create policy tags_insert on public.lead_tags for insert with check (public.is_workspace_member(workspace_id));
create policy properties_select on public.properties for select using (public.is_workspace_member(workspace_id));
create policy properties_write on public.properties for all
  using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy templates_select on public.message_templates for select using (public.is_workspace_member(workspace_id));
create policy templates_write on public.message_templates for all
  using (public.is_manager_or_owner(workspace_id)) with check (public.is_manager_or_owner(workspace_id));

-- leads: managers/owners see everything; agents see only leads assigned to them.
create policy leads_select on public.leads for select using (
  public.is_workspace_member(workspace_id)
  and (public.is_manager_or_owner(workspace_id) or assigned_agent_id = auth.uid())
);
create policy leads_insert on public.leads for insert with check (
  public.is_workspace_member(workspace_id)
  and (public.is_manager_or_owner(workspace_id) or assigned_agent_id = auth.uid())
);
create policy leads_update on public.leads for update
  using (public.is_workspace_member(workspace_id)
    and (public.is_manager_or_owner(workspace_id) or assigned_agent_id = auth.uid()))
  with check (public.is_workspace_member(workspace_id)
    and (public.is_manager_or_owner(workspace_id) or assigned_agent_id = auth.uid()));
create policy leads_delete on public.leads for delete using (public.workspace_role(workspace_id) = 'owner');

-- Lead child tables inherit lead visibility through an EXISTS on leads (which is itself RLS-filtered).
create policy tag_assign_select on public.lead_tag_assignments for select
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy tag_assign_write on public.lead_tag_assignments for all
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id))
  with check (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));

create policy activities_select on public.lead_activities for select
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy activities_insert on public.lead_activities for insert
  with check (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));

create policy notes_select on public.lead_notes for select
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy notes_insert on public.lead_notes for insert
  with check (public.is_workspace_member(workspace_id) and author_id = auth.uid()
    and exists (select 1 from public.leads l where l.id = lead_id));

create policy assignments_select on public.lead_assignments for select
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy assignments_insert on public.lead_assignments for insert
  with check (public.is_workspace_member(workspace_id) and assigned_by = auth.uid());

create policy tasks_select on public.follow_up_tasks for select using (
  public.is_workspace_member(workspace_id)
  and (public.is_manager_or_owner(workspace_id) or assigned_to = auth.uid()
       or exists (select 1 from public.leads l where l.id = lead_id))
);
create policy tasks_insert on public.follow_up_tasks for insert
  with check (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy tasks_update on public.follow_up_tasks for update
  using (public.is_workspace_member(workspace_id)
    and (public.is_manager_or_owner(workspace_id) or assigned_to = auth.uid()))
  with check (public.is_workspace_member(workspace_id));

create policy lead_properties_all on public.lead_properties for all
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id))
  with check (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));

create policy visits_select on public.site_visits for select
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy visits_write on public.site_visits for all
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id))
  with check (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));

create policy messages_select on public.communication_messages for select
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy messages_insert on public.communication_messages for insert
  with check (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));

create policy consents_select on public.communication_consents for select
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy consents_insert on public.communication_consents for insert
  with check (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));

create policy ai_select on public.ai_insights for select
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy ai_insert on public.ai_insights for insert
  with check (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));
create policy ai_update on public.ai_insights for update
  using (public.is_workspace_member(workspace_id) and exists (select 1 from public.leads l where l.id = lead_id));

-- Notifications: a user sees only their own; managers may create them for teammates (automation).
create policy notifications_select on public.notifications for select
  using (user_id = auth.uid() and public.is_workspace_member(workspace_id));
create policy notifications_insert on public.notifications for insert
  with check (public.is_workspace_member(workspace_id) and (user_id = auth.uid() or public.is_manager_or_owner(workspace_id)));
create policy notifications_update on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy notif_prefs_all on public.notification_preferences for all
  using (user_id = auth.uid() and public.is_workspace_member(workspace_id))
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));

-- Automation: members read, managers write.
create policy workflows_select on public.automation_workflows for select using (public.is_workspace_member(workspace_id));
create policy workflows_update on public.automation_workflows for update
  using (public.is_manager_or_owner(workspace_id)) with check (public.is_manager_or_owner(workspace_id));
create policy auto_events_select on public.automation_events for select using (public.is_manager_or_owner(workspace_id));
create policy auto_events_insert on public.automation_events for insert with check (public.is_manager_or_owner(workspace_id));
create policy auto_runs_select on public.automation_runs for select using (public.is_workspace_member(workspace_id));
create policy auto_runs_insert on public.automation_runs for insert with check (public.is_manager_or_owner(workspace_id));
create policy auto_runs_update on public.automation_runs for update
  using (public.is_manager_or_owner(workspace_id)) with check (public.is_manager_or_owner(workspace_id));

create policy integrations_select on public.integration_connections for select using (public.is_manager_or_owner(workspace_id));
create policy integrations_write on public.integration_connections for all
  using (public.workspace_role(workspace_id) = 'owner') with check (public.workspace_role(workspace_id) = 'owner');

-- Audit log is append-only for users and readable by managers.
create policy audit_select on public.audit_logs for select using (public.is_manager_or_owner(workspace_id));
create policy audit_insert on public.audit_logs for insert
  with check (public.is_workspace_member(workspace_id) and actor_id = auth.uid());

-- Table privileges (Supabase grants these by default; stated explicitly so the model is reviewable).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke all on public.workspace_secrets from authenticated;
revoke all on public.integration_secrets from authenticated;
revoke update, delete on public.audit_logs from authenticated;
revoke delete on public.lead_activities from authenticated;
