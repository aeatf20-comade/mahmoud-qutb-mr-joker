-- Full Custom CRM Schema for CRM شركة عقارات وتطوير عقاري (شركة عقارات وتطوير عقاري)
-- Requirements: موقع ونظام CRM لشركة عقارات
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  whatsapp_number text not null,
  service_type text default 'شركة عقارات وتطوير عقاري',
  deal_value numeric default 0,
  status text not null default 'new'
);
create table if not exists public.operations_projects (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id) on delete set null,
  project_name text not null,
  stage text default 'in_progress',
  progress integer default 25,
  assigned_engineer text default 'Mr. Joker',
  created_at timestamptz not null default now()
);
alter table public.leads enable row level security;
alter table public.operations_projects enable row level security;
create policy "Allow public insert leads" on public.leads for insert to anon, authenticated with check (true);
create policy "Allow auth manage leads" on public.leads for all to authenticated using (true) with check (true);
create policy "Allow auth manage projects" on public.operations_projects for all to authenticated using (true) with check (true);