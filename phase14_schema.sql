-- ================================================================
-- AnxietyCore — phase14_schema.sql
-- Enterprise / NHS Secondary Login System
-- Run AFTER supabase_schema.sql (additive only — no table drops)
-- ================================================================

-- ── 1. Extend org_invites with invite_token alias + org_code ────
-- The main org_invites table already has invite_code (hex token).
-- We add a human-readable org_code column to organizations for
-- easier sharing (e.g. NHS-LEEDS-2024 vs a random hex string).

do $$ begin
  if not exists (
    select 1 from information_schema.columns
    where table_name='organizations' and column_name='org_code'
  ) then
    alter table organizations add column org_code text unique default null;
  end if;
end $$;

-- Populate org_code for any existing orgs that don't have one
update organizations
set org_code = upper(substring(slug, 1, 12))
where org_code is null;

-- Index for fast org_code lookup
create index if not exists orgs_code_idx on organizations (org_code) where org_code is not null;

-- ── 2. Extend org_members with enterprise_role ──────────────────
-- enterprise_role is more granular than org_role.
-- org_role: 'member'|'manager'|'org_admin'|'clinician'|'coach'
-- enterprise_role: NHS-specific / education / emergency roles

do $$ begin
  if not exists (
    select 1 from information_schema.columns
    where table_name='org_members' and column_name='enterprise_role'
  ) then
    alter table org_members add column enterprise_role text default null;
    -- valid: 'organisation_owner'|'organisation_admin'|'department_manager'|
    --        'hr_manager'|'clinician'|'safeguarding_officer'|
    --        'wellbeing_coordinator'|'team_leader'|'nhs_admin'|
    --        'enterprise_member'
  end if;
end $$;

-- ── 3. Extend org_members with department field ─────────────────
do $$ begin
  if not exists (
    select 1 from information_schema.columns
    where table_name='org_members' and column_name='department'
  ) then
    alter table org_members add column department text default null;
  end if;
end $$;

-- ── 4. Extend org_invites with invite_message ───────────────────
do $$ begin
  if not exists (
    select 1 from information_schema.columns
    where table_name='org_invites' and column_name='invite_message'
  ) then
    alter table org_invites add column invite_message text default null;
  end if;
end $$;

-- ── 5. Add enterprise_type to profiles ──────────────────────────
-- Tracks which enterprise role the user has across the platform.
do $$ begin
  if not exists (
    select 1 from information_schema.columns
    where table_name='profiles' and column_name='enterprise_role'
  ) then
    alter table profiles add column enterprise_role text default null;
  end if;
end $$;

-- ── 6. Org session logs (audit trail for enterprise logins) ─────
create table if not exists org_session_logs (
  id           uuid         primary key default gen_random_uuid(),
  user_id      uuid         not null references auth.users(id) on delete cascade,
  org_id       uuid         not null references organizations(id) on delete cascade,
  action       text         not null,   -- 'login'|'logout'|'switch_org'|'accept_invite'
  ip_address   text         default null,
  user_agent   text         default null,
  metadata     jsonb        default '{}',
  created_at   timestamptz  default now()
);

alter table org_session_logs enable row level security;

drop policy if exists "org_session_logs: own" on org_session_logs;
create policy "org_session_logs: own"
  on org_session_logs for select
  using (user_id = auth.uid());

drop policy if exists "org_session_logs: admin all" on org_session_logs;
create policy "org_session_logs: admin all"
  on org_session_logs for all
  using (exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin'));

drop policy if exists "org_session_logs: org_admin read" on org_session_logs;
create policy "org_session_logs: org_admin read"
  on org_session_logs for select
  using (
    org_id in (
      select org_id from org_members
      where user_id = auth.uid() and org_role = 'org_admin'
    )
  );

create index if not exists org_session_logs_org_idx  on org_session_logs (org_id, created_at desc);
create index if not exists org_session_logs_user_idx on org_session_logs (user_id, created_at desc);

-- ── 7. Org departments ──────────────────────────────────────────
create table if not exists org_departments (
  id           uuid    primary key default gen_random_uuid(),
  org_id       uuid    not null references organizations(id) on delete cascade,
  name         text    not null,
  manager_id   uuid    references auth.users(id) on delete set null,
  color        text    default '#D4AF37',
  active       boolean not null default true,
  created_at   timestamptz default now(),
  unique (org_id, name)
);

alter table org_departments enable row level security;

drop policy if exists "org_departments: members read" on org_departments;
create policy "org_departments: members read"
  on org_departments for select
  using (
    org_id in (select org_id from org_members where user_id = auth.uid())
    or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
  );

drop policy if exists "org_departments: org_admin manage" on org_departments;
create policy "org_departments: org_admin manage"
  on org_departments for all
  using (
    org_id in (select org_id from org_members where user_id = auth.uid() and org_role = 'org_admin')
    or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
  );

create index if not exists org_depts_org_idx on org_departments (org_id, active);

-- ── 8. RLS policy: lookup org by slug (needed for invite flow) ──
drop policy if exists "organizations: public slug lookup" on organizations;
create policy "organizations: public slug lookup"
  on organizations for select
  using (active = true);  -- any authenticated user can look up an active org by slug

-- ── 9. Multi-org support view ───────────────────────────────────
-- Helper view: all orgs a user belongs to (for org switcher)
create or replace view user_org_memberships as
  select
    om.user_id,
    om.org_id,
    om.org_role,
    om.enterprise_role,
    om.department,
    om.joined_at,
    o.name        as org_name,
    o.type        as org_type,
    o.slug        as org_slug,
    o.org_code,
    o.plan        as org_plan,
    o.active      as org_active,
    o.logo_url,
    o.primary_color
  from org_members om
  join organizations o on o.id = om.org_id
  where om.active = true;

-- ── 10. Seed default enterprise features in feature_flags ───────
insert into feature_flags (flag_key, display_name, description, enabled, rollout_pct, staff_only)
values
  ('enterprise_login',      'Enterprise Login',      'Secondary enterprise/NHS login flow',      true,  100, false),
  ('org_invite_system',     'Org Invite System',     'Token + email + org code invite system',   true,  100, false),
  ('multi_org_switcher',    'Multi-Org Switcher',    'Switch between multiple org memberships',  true,  100, false),
  ('nhs_dashboard',         'NHS Dashboard',         'NHS-specific wellbeing dashboard',         true,  100, false),
  ('white_label_enterprise','White Label Enterprise','Org custom branding in enterprise login',  true,  100, false)
on conflict (flag_key) do update
  set enabled = excluded.enabled, rollout_pct = excluded.rollout_pct;

-- ── DONE ─────────────────────────────────────────────────────────
-- All changes are additive. Safe to re-run.
-- Tables: org_session_logs, org_departments (new)
-- Columns: organizations.org_code, org_members.enterprise_role,
--          org_members.department, org_invites.invite_message,
--          profiles.enterprise_role (all new, nullable)
