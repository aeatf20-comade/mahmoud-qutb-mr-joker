create table movies (id bigint generated always as identity primary key, title text, category text, video_url text);

alter table movies enable row level security;

create policy "السماح بالقراءة للجميع" on movies for select using (true);

create index idx_movies_category on movies(category);