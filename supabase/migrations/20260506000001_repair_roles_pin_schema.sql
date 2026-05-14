-- Repair/create the role + PIN schema required by the Netlify-deployed dashboard.
-- Netlify publishes static files only; run this SQL in Supabase if login PINs fail
-- with a schema-cache / missing-column error.

create extension if not exists pgcrypto;

create table if not exists public.roles (
  id uuid primary key default gen_random_uuid(),
  role_code text not null,
  name text not null,
  title text default 'BDM',
  role_type text not null default 'bdm',
  territory text,
  counties text[] not null default '{}'::text[],
  email text,
  phone text,
  pin text,
  parent_role text,
  status text not null default 'active',
  sort_order integer not null default 0,
  color text,
  icon text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

alter table public.roles add column if not exists id uuid default gen_random_uuid();
alter table public.roles add column if not exists role_code text;
alter table public.roles add column if not exists name text;
alter table public.roles add column if not exists title text default 'BDM';
alter table public.roles add column if not exists role_type text default 'bdm';
alter table public.roles add column if not exists territory text;
alter table public.roles add column if not exists counties text[] default '{}'::text[];
alter table public.roles add column if not exists email text;
alter table public.roles add column if not exists phone text;
alter table public.roles add column if not exists pin text;
alter table public.roles add column if not exists parent_role text;
alter table public.roles add column if not exists status text default 'active';
alter table public.roles add column if not exists sort_order integer default 0;
alter table public.roles add column if not exists color text;
alter table public.roles add column if not exists icon text;
alter table public.roles add column if not exists created_at timestamp with time zone default now();
alter table public.roles add column if not exists updated_at timestamp with time zone default now();

alter table public.roles alter column counties set default '{}'::text[];
alter table public.roles alter column status set default 'active';
alter table public.roles alter column sort_order set default 0;

alter table public.roles drop constraint if exists roles_pin_4_digit;
alter table public.roles add constraint roles_pin_4_digit check (pin is null or pin ~ '^[0-9]{4}$') not valid;

insert into public.roles (role_code, name, title, role_type, territory, counties, email, phone, pin, status, sort_order, color, icon)
select 'B1', 'Brandon Bynum', 'BDM', 'bdm', 'Illinois', array['Lake','McHenry','Kane'], 'brandon@smkwik.com', '979.637.8453', '2025', 'active', 0, '#22c55e', '🟢'
where not exists (select 1 from public.roles where role_code = 'B1');

insert into public.roles (role_code, name, title, role_type, territory, counties, email, phone, pin, status, sort_order, color, icon)
select 'B2', 'Ben Krejcarek', 'BDM', 'bdm', 'Wisconsin', array['Kenosha','Racine','Milwaukee'], 'benk@smkwik.com', '920.217.0431', '3025', 'active', 1, '#22c55e', '🟢'
where not exists (select 1 from public.roles where role_code = 'B2');

insert into public.roles (role_code, name, title, role_type, territory, counties, email, phone, pin, status, sort_order, color, icon)
select 'D1', 'Dan Falese', 'Director', 'director', 'All Territories', array['IL','WI Director'], 'danf@smkwik.com', '630.768.6950', '1111', 'active', 2, '#818cf8', '👔'
where not exists (select 1 from public.roles where role_code = 'D1');

update public.roles set pin = '2025', updated_at = now() where role_code = 'B1' and pin is null;
update public.roles set pin = '3025', updated_at = now() where role_code = 'B2' and pin is null;
update public.roles set pin = '1111', updated_at = now() where role_code = 'D1' and pin is null;

create index if not exists roles_role_code_idx on public.roles (role_code);
create index if not exists roles_status_sort_idx on public.roles (status, sort_order);

-- Unique constraint on role_code to prevent duplicate seeds on repeated migration runs.
alter table public.roles drop constraint if exists roles_code_unique;
alter table public.roles add constraint roles_code_unique unique (role_code);

-- RLS: roles table contains PINs — allow anon reads (required for PIN auth) but block
-- writes via anon key so PINs can only be changed through the SQL editor or admin tooling.
alter table public.roles enable row level security;

create policy "roles_anon_select" on public.roles
  for select to anon using (true);
