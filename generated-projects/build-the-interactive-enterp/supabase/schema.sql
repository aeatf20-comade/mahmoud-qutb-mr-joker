-- Database Schema for منظومة شركة أعمال متكاملة (شركة أعمال متكاملة)
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  whatsapp_number text not null,
  industry text not null default 'شركة أعمال متكاملة',
  notes text,
  status text not null default 'new'
);
alter table public.leads enable row level security;
create policy "Allow public insert leads" on public.leads for insert to anon, authenticated with check (true);
create policy "Allow auth read leads" on public.leads for select to authenticated using (true);