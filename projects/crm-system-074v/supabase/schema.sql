-- ============================================================================
-- Mahmoud Qutb CRM — PostgreSQL & Supabase Schema (Production Best Practices)
-- ============================================================================

-- 1) جدول الصفقات والعملاء (Sales & Deals)
create table if not exists public.deals (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  client_name text not null check (char_length(trim(client_name)) > 0),
  company text not null default '',
  amount numeric(12, 2) not null default 0 check (amount >= 0),
  stage text not null default 'جديدة' check (stage in ('جديدة', 'قيد التفاوض', 'مكتملة', 'مفقودة')),
  follow_up_date date,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

-- 2) جدول المهام التشغيلية (Operations & Tasks)
create table if not exists public.tasks (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  category text not null check (char_length(trim(category)) > 0),
  priority text not null default 'متوسطة' check (priority in ('منخفضة', 'متوسطة', 'عالية')),
  status text not null default 'جديدة' check (status in ('جديدة', 'قيد التنفيذ', 'مكتملة')),
  due_date date,
  created_at timestamptz not null default timezone('utc'::text, now()),
  updated_at timestamptz not null default timezone('utc'::text, now())
);

-- فهارس مركبة وفردية لتحسين أداء الاستعلامات وسياسات RLS
create index if not exists idx_deals_user_created on public.deals (user_id, created_at desc);
create index if not exists idx_deals_stage on public.deals (stage);

create index if not exists idx_tasks_user_created on public.tasks (user_id, created_at desc);
create index if not exists idx_tasks_status on public.tasks (status);
create index if not exists idx_tasks_category on public.tasks (category);

-- تفعيل حماية الصفوف (Row Level Security)
alter table public.deals enable row level security;
alter table public.tasks enable row level security;

-- سياسات الأمان المحسّنة باستخدام (select auth.uid()) لتخزين التقييم لكل استعلام
drop policy if exists "deals_authenticated_isolation" on public.deals;
create policy "deals_authenticated_isolation"
  on public.deals
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "tasks_authenticated_isolation" on public.tasks;
create policy "tasks_authenticated_isolation"
  on public.tasks
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
