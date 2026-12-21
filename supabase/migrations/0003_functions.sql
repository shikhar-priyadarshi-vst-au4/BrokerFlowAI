-- RPCs used by the application.

-- Creates a workspace for the calling user, makes them owner, and seeds defaults.
create function public.create_workspace(
  p_name text,
  p_timezone text default 'Asia/Kolkata',
  p_locations text[] default '{}',
  p_contact_email text default null,
  p_contact_phone text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_ws uuid;
  v_slug text;
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  if exists (select 1 from public.workspace_members where user_id = v_user and status = 'active') then
    raise exception 'user already belongs to a workspace' using errcode = '23505';
  end if;

  v_slug := lower(regexp_replace(p_name, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.workspaces (name, slug, timezone, locations, contact_email, contact_phone, created_by)
  values (trim(p_name), v_slug, p_timezone, coalesce(p_locations, '{}'), p_contact_email, p_contact_phone, v_user)
  returning id into v_ws;

  insert into public.workspace_secrets (workspace_id) values (v_ws);
  insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, v_user, 'owner');

  insert into public.lead_sources (workspace_id, name)
  select v_ws, s from unnest(array['Website', 'Phone Call', 'WhatsApp', 'Referral', 'Property Portal', 'Social Media', 'Walk-in', 'CSV Import', 'Manual Entry']) s;

  insert into public.automation_workflows (workspace_id, key, name, description, config) values
    (v_ws, 'new_lead_received', 'New lead received',
      'Checks duplicates, applies assignment rules and notifies the assigned agent.', '{}'::jsonb),
    (v_ws, 'lead_not_contacted', 'Lead not contacted',
      'Flags leads nobody has contacted within the configured period, creates one follow-up task and escalates.', '{}'::jsonb),
    (v_ws, 'follow_up_due', 'Follow-up due',
      'Creates an in-app notification when a follow-up task reaches its due time.', '{}'::jsonb);

  insert into public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id, after)
  values (v_ws, v_user, 'workspace.created', 'workspace', v_ws, jsonb_build_object('name', p_name));

  return v_ws;
end $$;

-- Joins the calling user to every workspace that invited their email address.
create function public.accept_my_invitations() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_count integer := 0;
  r record;
begin
  if v_user is null then
    raise exception 'authentication required' using errcode = '28000';
  end if;
  select lower(email) into v_email from auth.users where id = v_user;
  if v_email is null then return 0; end if;

  for r in
    select * from public.workspace_invitations where status = 'pending' and lower(email) = v_email
  loop
    insert into public.workspace_members (workspace_id, user_id, role)
    values (r.workspace_id, v_user, r.role)
    on conflict (workspace_id, user_id) do nothing;
    update public.workspace_invitations set status = 'accepted', accepted_at = now() where id = r.id;
    insert into public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id, after)
    values (r.workspace_id, v_user, 'invitation.accepted', 'invitation', r.id, jsonb_build_object('role', r.role));
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Dashboard statistics, computed entirely from database rows. SECURITY INVOKER: RLS applies,
-- so an agent only ever aggregates their own leads.
create function public.dashboard_stats(
  p_workspace uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_agent uuid default null,
  p_source uuid default null
) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare
  v_tz text;
  v_day_start timestamptz;
  v_day_end timestamptz;
  result jsonb;
begin
  if not public.is_workspace_member(p_workspace) then
    raise exception 'not a member of this workspace' using errcode = '42501';
  end if;
  select timezone into v_tz from public.workspaces where id = p_workspace;
  v_day_start := date_trunc('day', now() at time zone v_tz) at time zone v_tz;
  v_day_end := v_day_start + interval '1 day';

  with scoped as (
    select l.* from public.leads l
    where l.workspace_id = p_workspace and l.archived_at is null
      and (p_agent is null or l.assigned_agent_id = p_agent)
      and (p_source is null or l.source_id = p_source)
  ),
  ranged as (select * from scoped where created_at >= p_from and created_at < p_to),
  open_tasks as (
    select t.* from public.follow_up_tasks t
    join scoped s on s.id = t.lead_id
    where t.workspace_id = p_workspace and t.status = 'open'
  )
  select jsonb_build_object(
    'kpis', jsonb_build_object(
      'total_leads', (select count(*) from ranged),
      'new_today', (select count(*) from scoped where created_at >= v_day_start and created_at < v_day_end),
      'uncontacted', (select count(*) from ranged where last_contacted_at is null and status = 'new'),
      'high_priority', (select count(*) from ranged where priority in ('high', 'urgent') and status not in ('won', 'lost')),
      'followups_due_today', (select count(*) from open_tasks where due_at >= v_day_start and due_at < v_day_end),
      'overdue_followups', (select count(*) from open_tasks where due_at < now()),
      'site_visits_scheduled', (select count(*) from ranged where status = 'site_visit_scheduled'),
      'converted', (select count(*) from ranged where status = 'won'),
      'lost', (select count(*) from ranged where status = 'lost')
    ),
    'funnel', coalesce((select jsonb_object_agg(status, c) from (select status, count(*) c from ranged group by status) f), '{}'::jsonb),
    'over_time', coalesce((
      select jsonb_agg(jsonb_build_object('date', d, 'count', c) order by d)
      from (select (created_at at time zone v_tz)::date d, count(*) c from ranged group by 1) t), '[]'::jsonb),
    'by_source', coalesce((
      select jsonb_agg(jsonb_build_object('source', name, 'count', c) order by c desc)
      from (select coalesce(ls.name, 'Unknown') name, count(*) c
            from ranged r left join public.lead_sources ls on ls.id = r.source_id group by 1) s), '[]'::jsonb),
    'by_agent', coalesce((
      select jsonb_agg(jsonb_build_object('agent_id', agent_id, 'name', name, 'assigned', assigned, 'won', won, 'overdue', overdue) order by assigned desc)
      from (
        select m.user_id agent_id, coalesce(nullif(p.full_name, ''), p.email) name,
          (select count(*) from ranged r where r.assigned_agent_id = m.user_id) assigned,
          (select count(*) from ranged r where r.assigned_agent_id = m.user_id and r.status = 'won') won,
          (select count(*) from open_tasks t where t.assigned_to = m.user_id and t.due_at < now()) overdue
        from public.workspace_members m join public.user_profiles p on p.id = m.user_id
        where m.workspace_id = p_workspace and m.status = 'active' and m.role in ('agent', 'manager')
      ) a), '[]'::jsonb),
    'automation', coalesce((
      select jsonb_object_agg(status, c)
      from (select status, count(*) c from public.automation_runs
            where workspace_id = p_workspace and started_at > now() - interval '7 days' group by status) ar), '{}'::jsonb)
  ) into result;

  return result;
end $$;

-- Controlled merge of a duplicate lead into a primary lead. SECURITY DEFINER because history tables have no
-- UPDATE policies for users; the function itself enforces same-workspace + manager/owner (via auth.uid()). Never overwrites populated fields on the
-- primary; history is moved, not copied; the secondary is archived and linked; an audit row is written.
create function public.merge_leads(p_primary uuid, p_secondary uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.leads;
  b public.leads;
begin
  if p_primary = p_secondary then
    raise exception 'cannot merge a lead into itself';
  end if;
  select * into a from public.leads where id = p_primary;
  select * into b from public.leads where id = p_secondary;
  if a.id is null or b.id is null then
    raise exception 'lead not found or not accessible' using errcode = '42501';
  end if;
  if a.workspace_id <> b.workspace_id then
    raise exception 'leads belong to different workspaces' using errcode = '42501';
  end if;
  if not public.is_manager_or_owner(a.workspace_id) then
    raise exception 'only managers and owners can merge leads' using errcode = '42501';
  end if;
  if a.archived_at is not null or b.archived_at is not null then
    raise exception 'cannot merge archived leads';
  end if;

  update public.lead_activities set lead_id = a.id where lead_id = b.id;
  update public.lead_notes set lead_id = a.id where lead_id = b.id;
  update public.follow_up_tasks set lead_id = a.id where lead_id = b.id;
  update public.site_visits set lead_id = a.id where lead_id = b.id;
  update public.communication_messages set lead_id = a.id where lead_id = b.id;
  update public.communication_consents set lead_id = a.id where lead_id = b.id;
  update public.ai_insights set lead_id = a.id where lead_id = b.id;
  update public.lead_assignments set lead_id = a.id where lead_id = b.id;
  insert into public.lead_properties (lead_id, property_id, workspace_id, relation)
    select a.id, property_id, workspace_id, relation from public.lead_properties where lead_id = b.id
    on conflict (lead_id, property_id) do nothing;
  delete from public.lead_properties where lead_id = b.id;
  insert into public.lead_tag_assignments (lead_id, tag_id, workspace_id)
    select a.id, tag_id, workspace_id from public.lead_tag_assignments where lead_id = b.id
    on conflict (lead_id, tag_id) do nothing;
  delete from public.lead_tag_assignments where lead_id = b.id;

  -- Fill only blanks on the primary.
  update public.leads set
    email = coalesce(email, b.email),
    email_normalized = coalesce(email_normalized, b.email_normalized),
    alt_phone = coalesce(alt_phone, b.alt_phone),
    alt_phone_normalized = coalesce(alt_phone_normalized, b.alt_phone_normalized),
    property_type = coalesce(property_type, b.property_type),
    preferred_location = coalesce(preferred_location, b.preferred_location),
    budget_min = coalesce(budget_min, b.budget_min),
    budget_max = coalesce(budget_max, b.budget_max),
    bedrooms = coalesce(bedrooms, b.bedrooms),
    property_preferences = coalesce(property_preferences, b.property_preferences),
    additional_requirements = coalesce(additional_requirements, b.additional_requirements),
    last_contacted_at = greatest(last_contacted_at, b.last_contacted_at)
  where id = a.id;

  update public.leads set archived_at = now(), merged_into_id = a.id where id = b.id;

  insert into public.lead_activities (workspace_id, lead_id, actor_id, type, summary, metadata)
  values (a.workspace_id, a.id, auth.uid(), 'merged',
    'Merged duplicate lead "' || b.customer_name || '" into this record',
    jsonb_build_object('merged_lead_id', b.id));
  insert into public.audit_logs (workspace_id, actor_id, action, entity_type, entity_id, before, after)
  values (a.workspace_id, auth.uid(), 'lead.merged', 'lead', a.id, to_jsonb(b), jsonb_build_object('primary', a.id));
end $$;

grant execute on function public.create_workspace(text, text, text[], text, text) to authenticated;
grant execute on function public.accept_my_invitations() to authenticated;
grant execute on function public.dashboard_stats(uuid, timestamptz, timestamptz, uuid, uuid) to authenticated;
grant execute on function public.merge_leads(uuid, uuid) to authenticated;
