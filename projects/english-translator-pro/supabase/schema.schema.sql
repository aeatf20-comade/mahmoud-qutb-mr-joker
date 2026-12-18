create table if not exists translations (
 id bigint generated always as identity primary key,
 user_id uuid references auth.users(id),
 source_text text not null,
 target_text text not null,
 direction varchar(10) not null,
 created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

alter table translations enable row level security;

create policy "Allow individual user read access" on translations
 for select using (auth.uid() = user_id);

create policy "Allow individual user insert access" on translations
 for insert with check (auth.uid() = user_id);

create index idx_translations_user_id on translations(user_id);