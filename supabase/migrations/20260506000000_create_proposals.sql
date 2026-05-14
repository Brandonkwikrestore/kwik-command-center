create table if not exists public.proposals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamp with time zone not null default now(),
  client_name text,
  property_address text,
  loss_type text,
  categories jsonb not null default '[]'::jsonb,
  line_items jsonb not null default '[]'::jsonb,
  subtotal numeric not null default 0,
  tax numeric not null default 0,
  total numeric not null default 0,
  proposal_text text,
  created_by text,
  status text not null default 'draft' check (status in ('draft', 'sent', 'approved'))
);

create index if not exists proposals_created_at_idx on public.proposals (created_at desc);
create index if not exists proposals_status_idx on public.proposals (status);
create index if not exists proposals_created_by_idx on public.proposals (created_by);

-- RLS: enable row-level security. The app uses anon key with PIN auth (no Supabase Auth),
-- so the anon role is granted full access. Tighten these policies if Supabase Auth is added.
alter table public.proposals enable row level security;

create policy "proposals_anon_select" on public.proposals
  for select to anon using (true);

create policy "proposals_anon_insert" on public.proposals
  for insert to anon with check (true);

create policy "proposals_anon_update" on public.proposals
  for update to anon using (true) with check (true);
