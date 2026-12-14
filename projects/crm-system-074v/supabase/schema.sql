-- إنشاء جدول العملاء والمبيعات
create table if not exists clients (
 id bigint generated always as identity primary key,
 name text not null,
 email text,
 phone text,
 created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table if not exists deals (
 id bigint generated always as identity primary key,
 client_id bigint references clients(id),
 amount numeric(12, 2) not null,
 status text default 'جديدة',
 follow_up_date date,
 created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- تفعيل الحماية والأمان RLS
alter table clients enable row level security;
alter table deals enable row level security;

create policy "السماح بالقراءة للمستخدمين المصرح لهم" on clients
 for select using (auth.uid() is not null);

create policy "السماح بالقراءة للمستخدمين المصرح لهم على الصفقات" on deals
 for select using (auth.uid() is not null);

-- إنشاء فهارس لتحسين الأداء
create index if not exists idx_clients_name on clients(name);
create index if not exists idx_deals_status on deals(status);