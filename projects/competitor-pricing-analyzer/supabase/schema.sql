-- ============================================================================
-- Supabase PostgreSQL Schema for: competitor-pricing-analyzer
-- Best Practices Applied:
--   1) bigint generated always as identity primary key (no UUIDv4 fragmentation)
--   2) Row Level Security (RLS) enabled with cached (select auth.uid())
--   3) Composite & foreign-key B-tree indexes for fast tenant/status filtering
-- ============================================================================

create table if not exists public.competitor_pricing_analyzer_records (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  status text not null default 'active' check (status in ('active', 'pending', 'completed', 'archived')),
  amount numeric(12, 2) not null default 0,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists competitor_pricing_analyzer_records_user_created_idx
  on public.competitor_pricing_analyzer_records (user_id, created_at desc);

create index if not exists competitor_pricing_analyzer_records_status_idx
  on public.competitor_pricing_analyzer_records (status);

alter table public.competitor_pricing_analyzer_records enable row level security;

drop policy if exists "competitor_pricing_analyzer_records_authenticated_own" on public.competitor_pricing_analyzer_records;
create policy "competitor_pricing_analyzer_records_authenticated_own"
  on public.competitor_pricing_analyzer_records
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "competitor_pricing_analyzer_records_public_insert" on public.competitor_pricing_analyzer_records;
create policy "competitor_pricing_analyzer_records_public_insert"
  on public.competitor_pricing_analyzer_records
  for insert
  to anon
  with check (user_id is null);
