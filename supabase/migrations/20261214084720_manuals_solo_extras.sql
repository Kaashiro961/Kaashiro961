/*
# Manuals, personal homebrew, solo sessions, campaign extras

1. New Tables
- `manuals` — the user's PDF manual library (name, category, file url,
  extracted items jsonb, bookmarks).
- `personal_homebrew` — private homebrew of a user, independent of campaigns.
- `solo_sessions` — solo play sessions: character info, codex snapshot,
  message log (jsonb), running summary.
2. Modified Tables
- `campaigns`: add `board` (clue board jsonb), `books_off` (jsonb array),
  `has_pdf` (boolean).
3. Security
- RLS on the three new tables: strictly owner-scoped (auth.uid() = user_id),
  full CRUD for the owner only.
- Grants to authenticated for all new tables.
4. Notes
- Storage bucket `uploads` is created separately as a public bucket by the
  app's storage API, not in this migration.
*/

create table if not exists public.manuals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  category text not null default 'Regolamento',
  description text not null default '',
  file text not null default '',
  size bigint not null default 0,
  status text not null default 'stored',
  items jsonb not null default '[]',
  bookmarks jsonb not null default '[]',
  shared jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table if not exists public.personal_homebrew (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null default 'class',
  name text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists public.solo_sessions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  role text not null default '',
  goal text not null default '',
  sheet text not null default '',
  mods jsonb not null default '{}',
  scene text not null default '',
  lang text not null default 'it',
  codex text not null default '',
  summary text not null default '',
  messages jsonb not null default '[]',
  created_at timestamptz not null default now()
);

alter table public.campaigns add column if not exists board jsonb not null default '{}';
alter table public.campaigns add column if not exists books_off jsonb not null default '[]';
alter table public.campaigns add column if not exists has_pdf boolean not null default false;

alter table public.manuals enable row level security;
alter table public.personal_homebrew enable row level security;
alter table public.solo_sessions enable row level security;

drop policy if exists "owner reads manuals" on public.manuals;
create policy "owner reads manuals" on public.manuals for select to authenticated using (auth.uid() = user_id);
drop policy if exists "owner inserts manuals" on public.manuals;
create policy "owner inserts manuals" on public.manuals for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "owner updates manuals" on public.manuals;
create policy "owner updates manuals" on public.manuals for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "owner deletes manuals" on public.manuals;
create policy "owner deletes manuals" on public.manuals for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "owner reads personal homebrew" on public.personal_homebrew;
create policy "owner reads personal homebrew" on public.personal_homebrew for select to authenticated using (auth.uid() = user_id);
drop policy if exists "owner inserts personal homebrew" on public.personal_homebrew;
create policy "owner inserts personal homebrew" on public.personal_homebrew for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "owner updates personal homebrew" on public.personal_homebrew;
create policy "owner updates personal homebrew" on public.personal_homebrew for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "owner deletes personal homebrew" on public.personal_homebrew;
create policy "owner deletes personal homebrew" on public.personal_homebrew for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "owner reads solo sessions" on public.solo_sessions;
create policy "owner reads solo sessions" on public.solo_sessions for select to authenticated using (auth.uid() = user_id);
drop policy if exists "owner inserts solo sessions" on public.solo_sessions;
create policy "owner inserts solo sessions" on public.solo_sessions for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "owner updates solo sessions" on public.solo_sessions;
create policy "owner updates solo sessions" on public.solo_sessions for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "owner deletes solo sessions" on public.solo_sessions;
create policy "owner deletes solo sessions" on public.solo_sessions for delete to authenticated using (auth.uid() = user_id);

grant select, insert, update, delete on public.manuals to authenticated;
grant select, insert, update, delete on public.personal_homebrew to authenticated;
grant select, insert, update, delete on public.solo_sessions to authenticated;
