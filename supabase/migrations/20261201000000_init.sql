-- Tempo AI — initial schema
-- Every table is owned by a user and protected by Row Level Security so that
-- users can only ever read and write their own rows.

create extension if not exists "pgcrypto";

-- ─────────────────────────────────────────────────────────────────────────────
-- Profiles
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text check (char_length(full_name) <= 120),
  avatar_url  text,
  timezone    text not null default 'UTC',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Categories
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  color       text not null default 'slate'
                check (color in ('slate','blue','violet','green','amber','rose','teal','orange')),
  created_at  timestamptz not null default now(),
  unique (user_id, name)
);
create index if not exists categories_user_idx on public.categories (user_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- Events
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.events (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 200),
  description       text check (char_length(description) <= 5000),
  location          text check (char_length(location) <= 300),
  start_at          timestamptz not null,
  end_at            timestamptz not null,
  all_day           boolean not null default false,
  category_id       uuid references public.categories (id) on delete set null,
  priority          text not null default 'medium'
                      check (priority in ('low','medium','high','urgent')),
  status            text not null default 'scheduled'
                      check (status in ('scheduled','completed','missed','cancelled')),
  reminder_minutes  integer check (reminder_minutes is null or reminder_minutes between 0 and 10080),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint events_time_order check (end_at > start_at)
);
create index if not exists events_user_start_idx on public.events (user_id, start_at);
create index if not exists events_user_end_idx on public.events (user_id, end_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- Tasks
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.tasks (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null references auth.users (id) on delete cascade,
  title               text not null check (char_length(title) between 1 and 200),
  notes               text check (char_length(notes) <= 5000),
  due_at              timestamptz,
  priority            text not null default 'medium'
                        check (priority in ('low','medium','high','urgent')),
  status              text not null default 'todo'
                        check (status in ('todo','in_progress','done')),
  estimated_minutes   integer check (estimated_minutes is null or estimated_minutes between 5 and 1440),
  category_id         uuid references public.categories (id) on delete set null,
  scheduled_event_id  uuid references public.events (id) on delete set null,
  completed_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists tasks_user_status_idx on public.tasks (user_id, status);
create index if not exists tasks_user_due_idx on public.tasks (user_id, due_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- User preferences
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists public.user_preferences (
  user_id                   uuid primary key references auth.users (id) on delete cascade,
  work_start                time not null default '09:00',
  work_end                  time not null default '18:00',
  week_starts_on            smallint not null default 1 check (week_starts_on between 0 and 6),
  default_event_minutes     integer not null default 60 check (default_event_minutes between 5 and 720),
  default_reminder_minutes  integer check (default_reminder_minutes is null or default_reminder_minutes between 0 and 10080),
  time_format               text not null default '24h' check (time_format in ('12h','24h')),
  theme                     text not null default 'system' check (theme in ('light','dark','system')),
  updated_at                timestamptz not null default now(),
  constraint prefs_work_hours check (work_end > work_start)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- updated_at maintenance
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists events_updated_at on public.events;
create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();
drop trigger if exists tasks_updated_at on public.tasks;
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.set_updated_at();
drop trigger if exists prefs_updated_at on public.user_preferences;
create trigger prefs_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Ensure category references belong to the same user (prevents linking to
-- another user's category id even if guessed).
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.enforce_category_owner()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.category_id is not null and not exists (
    select 1 from public.categories c
    where c.id = new.category_id and c.user_id = new.user_id
  ) then
    raise exception 'Category does not belong to this user';
  end if;
  return new;
end;
$$;

drop trigger if exists events_category_owner on public.events;
create trigger events_category_owner before insert or update on public.events
  for each row execute function public.enforce_category_owner();
drop trigger if exists tasks_category_owner on public.tasks;
create trigger tasks_category_owner before insert or update on public.tasks
  for each row execute function public.enforce_category_owner();

-- ─────────────────────────────────────────────────────────────────────────────
-- New user bootstrap: profile, preferences and starter categories
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  insert into public.categories (user_id, name, color) values
    (new.id, 'Work',     'blue'),
    (new.id, 'Personal', 'orange'),
    (new.id, 'Health',   'teal'),
    (new.id, 'Study',    'amber'),
    (new.id, 'Social',   'rose')
  on conflict (user_id, name) do nothing;

  return new;
end;
$$;

-- Only the auth trigger should run this; never expose it via the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────────────────────────────────────
alter table public.profiles         enable row level security;
alter table public.categories       enable row level security;
alter table public.events           enable row level security;
alter table public.tasks            enable row level security;
alter table public.user_preferences enable row level security;

-- profiles (keyed by id)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- user_preferences (keyed by user_id)
drop policy if exists "prefs_select_own" on public.user_preferences;
create policy "prefs_select_own" on public.user_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "prefs_insert_own" on public.user_preferences;
create policy "prefs_insert_own" on public.user_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "prefs_update_own" on public.user_preferences;
create policy "prefs_update_own" on public.user_preferences
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- categories, events, tasks: full CRUD on own rows only
do $$
declare t text;
begin
  foreach t in array array['categories','events','tasks'] loop
    execute format('drop policy if exists "%1$s_select_own" on public.%1$I', t);
    execute format('create policy "%1$s_select_own" on public.%1$I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('drop policy if exists "%1$s_insert_own" on public.%1$I', t);
    execute format('create policy "%1$s_insert_own" on public.%1$I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('drop policy if exists "%1$s_update_own" on public.%1$I', t);
    execute format('create policy "%1$s_update_own" on public.%1$I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('drop policy if exists "%1$s_delete_own" on public.%1$I', t);
    execute format('create policy "%1$s_delete_own" on public.%1$I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;
