create table if not exists crm_operations (
 id bigint generated always as identity primary key,
 name text not null,
 owner text not null,
 status text not null,
 created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_crm_operations_status on crm_operations(status);

create table if not exists crm_sales (
 id bigint generated always as identity primary key,
 client text not null,
 value text not null,
 status text not null,
 created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_crm_sales_status on crm_sales(status);

create table if not exists crm_support (
 id text primary key,
 issue text not null,
 priority text not null,
 created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists idx_crm_support_priority on crm_support(priority);

alter table crm_operations enable row level security;
alter table crm_sales enable row level security;
alter table crm_support enable row level security;

create policy "Allow select for authenticated users" on crm_operations for select using (auth.uid() is not null);
create policy "Allow select for authenticated users" on crm_sales for select using (auth.uid() is not null);
create policy "Allow select for authenticated users" on crm_support for select using (auth.uid() is not null);
