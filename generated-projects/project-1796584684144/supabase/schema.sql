-- Mobile App Backend Tables for تطبيق عيادة ومركز طبي
create table if not exists public.mobile_orders (
  id uuid primary key default gen_random_uuid(),
  client_name text not null,
  phone text not null,
  industry text default 'عيادة ومركز طبي',
  details text,
  amount numeric default 0,
  status text default 'new',
  created_at timestamptz default now()
);
alter table public.mobile_orders enable row level security;
create policy "Allow public insert orders" on public.mobile_orders for insert to anon, authenticated with check (true);
create policy "Allow auth manage orders" on public.mobile_orders for all to authenticated using (true) with check (true);