-- Opt-in only. No real workspace is enrolled by this migration.
create table public.ask_atlas_brief_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  time_zone text not null default 'America/Chicago',
  enabled boolean not null default false
);

create table public.ask_atlas_crm_briefs (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  local_date date not null,
  slot text not null check (slot in ('morning', 'evening')),
  generated_at timestamptz not null,
  counts jsonb not null,
  items jsonb not null,
  primary key (organization_id, local_date, slot)
);

alter table public.ask_atlas_brief_settings enable row level security;
alter table public.ask_atlas_crm_briefs enable row level security;
revoke all on public.ask_atlas_brief_settings, public.ask_atlas_crm_briefs from public, anon, authenticated;
grant select, insert, update, delete on public.ask_atlas_brief_settings to service_role;
grant select, insert, delete on public.ask_atlas_crm_briefs to service_role;
grant select on public.ask_atlas_crm_briefs to authenticated;

create policy "Members read their own Ask Atlas briefs"
on public.ask_atlas_crm_briefs for select to authenticated
using (exists (
  select 1 from public.organization_memberships m
  where m.organization_id = ask_atlas_crm_briefs.organization_id
    and m.user_id = (select auth.uid())
));

create function public.generate_ask_atlas_crm_briefs(p_now timestamptz default now())
returns integer
language sql
security invoker
set search_path = ''
as $$
  with local_times as (
    select s.organization_id, p_now at time zone z.name as local_time
    from public.ask_atlas_brief_settings s
    join pg_catalog.pg_timezone_names z on z.name = s.time_zone
    where s.enabled
  ), pending as (
    select t.organization_id, t.local_time::date as local_date, slot.name as slot
    from local_times t
    join (values (8, 'morning'), (17, 'evening')) slot(hour, name)
      on extract(hour from t.local_time) = slot.hour
    where not exists (
      select 1 from public.ask_atlas_crm_briefs b
      where b.organization_id = t.organization_id
        and b.local_date = t.local_time::date and b.slot = slot.name
    )
  ), classified as (
    select p.organization_id, p.local_date, p.slot, o.id, o.name,
      o.next_action_due as due_date, o.created_at,
      case
        when o.next_action_due < p.local_date then 'overdue'
        when o.next_action_due = p.local_date then 'due_today'
        when (
          select q.value->>'status'
          from jsonb_array_elements(case
            when jsonb_typeof(o.metadata->'quotes') = 'array' then o.metadata->'quotes'
            else '[]'::jsonb
          end) with ordinality q(value, position)
          where q.value->>'createdAt' is not null
          order by q.value->>'createdAt' desc, q.position
          limit 1
        ) = 'sent' then 'estimate_pending'
        when o.stage in ('researching', 'qualified', 'needs_client_input',
                         'ready_for_follow_up', 'follow_up_queued')
             and not exists (
               select 1 from public.organization_opportunity_events e
               where e.organization_id = p.organization_id and e.opportunity_id = o.id
                 and e.event_type in ('contacted', 'reply_received')
             ) then 'needs_first_contact'
        else null
      end as category
    from pending p
    join public.organization_opportunities o on o.organization_id = p.organization_id
    where o.stage not in ('won', 'lost', 'archived')
  ), ranked as (
    select c.*, row_number() over (
      partition by organization_id, local_date, slot, category
      order by due_date nulls last, created_at desc, id
    ) as rank
    from classified c
    where category is not null
  ), summaries as (
    select r.organization_id, r.local_date, r.slot,
      jsonb_build_object(
        'overdue', count(*) filter (where r.category = 'overdue'),
        'estimate_pending', count(*) filter (where r.category = 'estimate_pending'),
        'due_today', count(*) filter (where r.category = 'due_today'),
        'needs_first_contact', count(*) filter (where r.category = 'needs_first_contact')
      ) as counts,
      jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', r.name, 'category', r.category, 'due_date', r.due_date
      ) order by case r.category when 'overdue' then 1 when 'due_today' then 2 when 'estimate_pending' then 3 else 4 end, r.rank)
        filter (where r.rank <= 3) as items
    from ranked r
    group by r.organization_id, r.local_date, r.slot
  ), inserted as (
    insert into public.ask_atlas_crm_briefs
      (organization_id, local_date, slot, generated_at, counts, items)
    select p.organization_id, p.local_date, p.slot, p_now,
      coalesce(s.counts, '{"overdue":0,"due_today":0,"estimate_pending":0,"needs_first_contact":0}'::jsonb),
      coalesce(s.items, '[]'::jsonb)
    from pending p
    left join summaries s using (organization_id, local_date, slot)
    on conflict (organization_id, local_date, slot) do nothing
    returning 1
  )
  select count(*)::integer from inserted;
$$;

revoke all on function public.generate_ask_atlas_crm_briefs(timestamptz) from public, anon, authenticated;
grant execute on function public.generate_ask_atlas_crm_briefs(timestamptz) to service_role;
