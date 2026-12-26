create table if not exists subscriptions (
 id bigint generated always as identity primary key,
 user_id uuid references auth.users(id),
 plan_name text not null,
 monthly_price numeric not null,
 status text default 'active',
 created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_subscriptions_user on subscriptions(user_id);

alter table subscriptions enable row level security;

create policy "المستخدمون يمكنهم قراءة اشتراكاتهم فقط" on subscriptions
 for select using (auth.uid() = user_id);