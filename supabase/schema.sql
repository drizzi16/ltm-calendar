-- Trading Calendar schema
-- Run this in the Supabase SQL editor on a fresh project.

create extension if not exists "pgcrypto";

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  color text not null,
  created_at timestamptz default now()
);

create table if not exists time_blocks (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members(id) on delete cascade,
  date date not null,
  start_time time not null,
  end_time time not null,
  label text,
  created_at timestamptz default now()
);

create index if not exists time_blocks_date_idx on time_blocks(date);
create index if not exists time_blocks_member_idx on time_blocks(member_id);

-- Public access (small private group, anon key only).
alter table members enable row level security;
alter table time_blocks enable row level security;

drop policy if exists "anyone can read members" on members;
drop policy if exists "anyone can write members" on members;
drop policy if exists "anyone can read blocks" on time_blocks;
drop policy if exists "anyone can write blocks" on time_blocks;

create policy "anyone can read members" on members for select using (true);
create policy "anyone can write members" on members for insert with check (true);
create policy "anyone can update members" on members for update using (true);
create policy "anyone can delete members" on members for delete using (true);

create policy "anyone can read blocks" on time_blocks for select using (true);
create policy "anyone can write blocks" on time_blocks for insert with check (true);
create policy "anyone can update blocks" on time_blocks for update using (true);
create policy "anyone can delete blocks" on time_blocks for delete using (true);

-- Seed initial members.
insert into members (name, color) values
  ('Toto',     '#22c55e'),
  ('Rizzi',    '#3b82f6'),
  ('Bernardo', '#f97316')
on conflict (name) do nothing;

-- Realtime publication.
alter publication supabase_realtime add table time_blocks;
alter publication supabase_realtime add table members;
