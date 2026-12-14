/*
# Core schema: profiles, campaigns, and campaign content

1. New Tables
- `profiles` — one row per user (id matches auth.users.id); public nickname.
- `campaigns` — a tabletop campaign; owner_id is the master.
- `campaign_members` — players of a campaign.
- `characters`, `entities`, `maps`, `timeline_events`, `sessions`, `homebrew`
  — campaign-scoped content tables with a flexible jsonb `data` column.
2. Security
- RLS enabled on every table; detailed policies are applied in the next
  migration after all tables exist.
3. Notes
- jsonb `data` columns keep the flexible per-entry fields the old MongoDB
  documents stored, so no data is lost in the move.
*/

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  nickname text,
  created_at timestamptz not null default now()
);

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  setting text not null default '',
  image text not null default '',
  ruleset text not null default 'dnd2024',
  player_sections jsonb not null default '["characters","tabletop"]',
  invite_code text unique,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.campaign_members (
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  nickname text not null default '',
  joined_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);

create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  data jsonb not null default '{}',
  hidden boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.entities (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  type text not null default 'note',
  summary text not null default '',
  content text not null default '',
  data jsonb not null default '{}',
  hidden boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.maps (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  image text not null default '',
  pins jsonb not null default '[]',
  hidden boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.timeline_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  year integer not null default 0,
  era text not null default '',
  entity_id uuid,
  hidden boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  data jsonb not null default '{}',
  rev integer not null default 0,
  hidden boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.homebrew (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  kind text not null default 'rule',
  data jsonb not null default '{}',
  hidden boolean not null default false,
  is_deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_campaigns_owner on public.campaigns(owner_id);
create index if not exists idx_members_user on public.campaign_members(user_id);
create index if not exists idx_characters_campaign on public.characters(campaign_id);
create index if not exists idx_entities_campaign on public.entities(campaign_id);
create index if not exists idx_maps_campaign on public.maps(campaign_id);
create index if not exists idx_events_campaign on public.timeline_events(campaign_id);
create index if not exists idx_sessions_campaign on public.sessions(campaign_id);
create index if not exists idx_homebrew_campaign on public.homebrew(campaign_id);

alter table public.profiles enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.characters enable row level security;
alter table public.entities enable row level security;
alter table public.maps enable row level security;
alter table public.timeline_events enable row level security;
alter table public.sessions enable row level security;
alter table public.homebrew enable row level security;
