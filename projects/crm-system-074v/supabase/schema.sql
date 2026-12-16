-- إنشاء جدول المهام
create table if not exists tasks (
 id bigint generated always as identity primary key,
 title text not null,
 category text not null,
 priority text default 'متوسطة',
 status text default 'جديدة',
 due_date date,
 created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- تفعيل الحماية والأمان RLS
alter table tasks enable row level security;

create policy "السماح بالقراءة والكتابة للمستخدمين المصرح لهم على المهام" on tasks
 for all using (auth.uid() is not null);

-- إنشاء فهارس لتحسين الأداء
create index if not exists idx_tasks_status on tasks(status);
create index if not exists idx_tasks_category on tasks(category);