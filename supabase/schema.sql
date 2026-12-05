-- ============================================================================
-- 🃏 Mahmoud Qutb Systems & Mr. Joker Autonomous Architect — Full CRM Schema
-- يشمل: المبيعات (leads) + الأوبريشن والمشاريع (projects) + خدمة العملاء (support_tickets) + الفريق (crm_users)
-- شغّل هذا الكود داخل Supabase -> SQL Editor -> New Query -> Run
-- ============================================================================

-- 1) جدول عملاء قسم المبيعات (Sales & Leads)
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  whatsapp_number text not null,
  service_type text not null,
  project_description text,
  "مشروع_وصف" text,
  deal_value numeric not null default 0,
  assigned_to text default 'مستر جوكر',
  status text not null default 'new' check (status in ('new', 'contacted', 'proposal', 'won', 'lost')),
  notes text,
  source text not null default 'website'
);

alter table public.leads add column if not exists deal_value numeric not null default 0;
alter table public.leads add column if not exists assigned_to text default 'مستر جوكر';
alter table public.leads add column if not exists "مشروع_وصف" text;

create index if not exists leads_created_at_idx on public.leads (created_at desc);

-- 2) جدول قسم الأوبريشن وتنفيذ المشاريع (Operations & Projects — مستر جوكر والفريق)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  lead_id uuid references public.leads(id) on delete set null,
  project_name text not null,
  client_name text not null,
  client_whatsapp text,
  service_type text,
  assigned_to text not null default 'مستر جوكر',
  stage text not null default 'planning' check (stage in ('planning', 'in_progress', 'review', 'delivered', 'on_hold')),
  progress integer not null default 15 check (progress >= 0 and progress <= 100),
  due_date date,
  notes text
);

create index if not exists projects_created_at_idx on public.projects (created_at desc);

-- 3) جدول قسم خدمة العملاء والدعم الفني 24/7 (Customer Support Tickets)
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  client_name text not null,
  client_whatsapp text,
  subject text not null,
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  assigned_to text default 'مستر جوكر',
  notes text
);

create index if not exists support_tickets_created_at_idx on public.support_tickets (created_at desc);

-- 4) جدول أعضاء الفريق والصلاحيات (CRM Users & Roles)
create table if not exists public.crm_users (
  id uuid primary key,
  created_at timestamptz not null default now(),
  email text unique not null,
  full_name text,
  role text not null default 'sales',
  department_role text not null default 'sales'
);

-- ============================================================================
-- تفعيل سياسات أمان الصفوف (Row Level Security — RLS)
-- ============================================================================
alter table public.leads enable row level security;
alter table public.projects enable row level security;
alter table public.support_tickets enable row level security;
alter table public.crm_users enable row level security;

-- سياسات جدول المبيعات (leads): السماح لمستر جوكر والزوار بتسجيل العملاء، وللفريق بالإدارة الكاملة
drop policy if exists "Allow public insert leads" on public.leads;
create policy "Allow public insert leads"
  on public.leads for insert to anon, authenticated with check (true);

drop policy if exists "Allow authenticated read leads" on public.leads;
create policy "Allow authenticated read leads"
  on public.leads for select to authenticated using (true);

drop policy if exists "Allow authenticated update leads" on public.leads;
create policy "Allow authenticated update leads"
  on public.leads for update to authenticated using (true) with check (true);

drop policy if exists "Allow authenticated delete leads" on public.leads;
create policy "Allow authenticated delete leads"
  on public.leads for delete to authenticated using (true);

-- سياسات جدول الأوبريشن والمشاريع (projects)
drop policy if exists "Allow full access projects for authenticated" on public.projects;
create policy "Allow full access projects for authenticated"
  on public.projects for all to authenticated using (true) with check (true);

drop policy if exists "Allow joker insert projects" on public.projects;
create policy "Allow joker insert projects"
  on public.projects for insert to anon with check (true);

-- سياسات جدول خدمة العملاء والدعم الفني (support_tickets)
drop policy if exists "Allow full access tickets for authenticated" on public.support_tickets;
create policy "Allow full access tickets for authenticated"
  on public.support_tickets for all to authenticated using (true) with check (true);

drop policy if exists "Allow public insert support tickets" on public.support_tickets;
create policy "Allow public insert support tickets"
  on public.support_tickets for insert to anon with check (true);

-- سياسات جدول الفريق (crm_users)
drop policy if exists "Allow authenticated manage crm_users" on public.crm_users;
create policy "Allow authenticated manage crm_users"
  on public.crm_users for all to authenticated using (true) with check (true);

-- 5) Mr. Joker Cloud Brain Memory (Equations, Rules & Smart Auditor)
create table if not exists public.joker_rules (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  title text not null,
  content text not null,
  category text not null default 'equation',
  audit_status text not null default 'valid',
  audit_note text,
  suggested_fix text,
  is_active boolean not null default true
);

alter table public.joker_rules enable row level security;

drop policy if exists "Allow read active joker_rules" on public.joker_rules;
create policy "Allow read active joker_rules"
  on public.joker_rules for select to anon, authenticated using (is_active = true);

drop policy if exists "Allow auth manage joker_rules" on public.joker_rules;
create policy "Allow auth manage joker_rules"
  on public.joker_rules for all to authenticated using (true) with check (true);

-- 6) Connected Projects Registry (Full Autonomous Software Engineer)
create table if not exists public.managed_projects (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  slug text unique not null,
  name text not null,
  local_path text not null,
  github_repo text,
  vercel_url text,
  build_cmd text default '',
  default_branch text not null default 'main',
  is_active boolean not null default true
);

alter table public.managed_projects enable row level security;

drop policy if exists "Allow read active managed_projects" on public.managed_projects;
create policy "Allow read active managed_projects"
  on public.managed_projects for select to anon, authenticated using (is_active = true);

drop policy if exists "Allow auth manage managed_projects" on public.managed_projects;
create policy "Allow auth manage managed_projects"
  on public.managed_projects for all to authenticated using (true) with check (true);

insert into public.managed_projects (slug, name, local_path, github_repo, vercel_url, default_branch)
values (
  'mahmoud-qutb',
  'Mahmoud Qutb Systems Developer (الموقع الرسمي + CRM + Mr. Joker)',
  'C:\Users\Hp\OneDrive\Desktop\mahmoud-landing',
  'https://github.com/aeatf20-comade/mahmoud-qutb-mr-joker',
  'https://mahmoud-qutb-systems.vercel.app',
  'main'
)
on conflict (slug) do nothing;
