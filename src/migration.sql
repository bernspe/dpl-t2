-- ─────────────────────────────────────────────────────────────────────────────
-- Dienstplaner — Supabase Migration
-- Run in: Supabase Dashboard → SQL Editor, or via supabase db push
-- ─────────────────────────────────────────────────────────────────────────────

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ── Organizations (multi-tenant) ──────────────────────────────────────────────
create table if not exists organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  created_at timestamptz default now()
);

-- ── User profiles (extends Supabase auth.users) ───────────────────────────────
create table if not exists profiles (
  id      uuid primary key references auth.users(id) on delete cascade,
  org_id  uuid references organizations(id),
  role    text not null default 'member'  -- 'admin' | 'member' | 'viewer'
);

-- Auto-create profile on signup
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id) values (new.id);
  return new;
end;
$$;

create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure handle_new_user();

-- ── Shifts ────────────────────────────────────────────────────────────────────
create table if not exists shifts (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid references organizations(id) on delete cascade,
  name            text not null,
  color           text not null default '#6366f1',
  required_skills text[]   default '{}',
  week_config     jsonb    not null default '{}',
  created_at      timestamptz default now()
);

-- ── Persons ───────────────────────────────────────────────────────────────────
create table if not exists persons (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid references organizations(id) on delete cascade,
  name       text not null,
  color      text not null default '#10b981',
  created_at timestamptz default now()
);

-- ── Person traits ─────────────────────────────────────────────────────────────
create table if not exists person_traits (
  person_id           uuid primary key references persons(id) on delete cascade,
  org_id              uuid references organizations(id) on delete cascade,
  skills              text[]  default '{}',
  traits              text[]  default '{}',
  max_shifts_per_week integer
);

-- ── Assignments ───────────────────────────────────────────────────────────────
create table if not exists assignments (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid references organizations(id) on delete cascade,
  day_iso    date not null,
  shift_id   uuid references shifts(id)  on delete cascade,
  person_id  uuid references persons(id) on delete cascade,
  created_at timestamptz default now(),
  unique (org_id, day_iso, shift_id, person_id)
);

-- Critical index: all windowed queries filter on (org_id, day_iso)
create index if not exists assignments_org_day_idx
  on assignments (org_id, day_iso);

-- ── Wishes ────────────────────────────────────────────────────────────────────
create table if not exists wishes (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid references organizations(id) on delete cascade,
  person_id  uuid references persons(id) on delete cascade,
  day_iso    date not null,
  shift_id   uuid references shifts(id) on delete set null,
  type       text not null check (type in ('preferred', 'unavailable')),
  note       text,
  created_at timestamptz default now()
);

create index if not exists wishes_org_day_idx
  on wishes (org_id, day_iso);

create index if not exists wishes_person_idx
  on wishes (org_id, person_id);

-- ── Row Level Security ────────────────────────────────────────────────────────
-- Users can only read/write rows that belong to their organization.

alter table shifts       enable row level security;
alter table persons      enable row level security;
alter table person_traits enable row level security;
alter table assignments  enable row level security;
alter table wishes       enable row level security;

-- Helper: get the current user's org_id
create or replace function my_org_id()
returns uuid language sql stable security definer as $$
  select org_id from profiles where id = auth.uid()
$$;

-- Shifts
create policy "org members can read shifts"
  on shifts for select using (org_id = my_org_id());
create policy "org admins can write shifts"
  on shifts for all using (
    org_id = my_org_id() and
    exists (select 1 from profiles where id = auth.uid() and role = 'admin')
  );

-- Persons
create policy "org members can read persons"
  on persons for select using (org_id = my_org_id());
create policy "org admins can write persons"
  on persons for all using (
    org_id = my_org_id() and
    exists (select 1 from profiles where id = auth.uid() and role = 'admin')
  );

-- Person traits
create policy "org members can read traits"
  on person_traits for select using (org_id = my_org_id());
create policy "org admins can write traits"
  on person_traits for all using (
    org_id = my_org_id() and
    exists (select 1 from profiles where id = auth.uid() and role = 'admin')
  );

-- Assignments — all members can read & write
create policy "org members can manage assignments"
  on assignments for all using (org_id = my_org_id());

-- Wishes — members manage their own, admins manage all
create policy "members can read all wishes in org"
  on wishes for select using (org_id = my_org_id());
create policy "members can write own wishes"
  on wishes for insert with check (
    org_id = my_org_id() and
    person_id in (select id from persons where org_id = my_org_id())
  );
create policy "members can update own wishes"
  on wishes for update using (
    org_id = my_org_id() and
    person_id in (select id from persons where org_id = my_org_id())
  );
create policy "admins can delete wishes"
  on wishes for delete using (
    org_id = my_org_id() and
    exists (select 1 from profiles where id = auth.uid() and role = 'admin')
  );

-- ── Realtime publication ──────────────────────────────────────────────────────
-- Enable realtime for collaboration (optional — enable in Supabase Dashboard too)
alter publication supabase_realtime add table assignments;
alter publication supabase_realtime add table wishes;
