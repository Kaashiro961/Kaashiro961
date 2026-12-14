/*
# Row level security: campaign membership access model

1. New Functions
- `is_member(uuid)` — security invoker helper: true when the caller is the
  campaign master (owner) or a listed member of a live campaign.
2. Security (RLS on every table; grants to authenticated only — this app requires sign-in)
- profiles: each user sees and edits only their own row.
- campaigns: master has full control of their campaigns; members can view.
- campaign_members: the master manages members; a member sees their own row.
- content tables (characters, entities, maps, timeline_events, sessions,
  homebrew): members of the campaign can read; the master can write anything;
  players can write only their own rows.
3. Notes
- Policies are dropped first so the migration is idempotent.
- The helper is a security invoker function so the campaigns and
  campaign_members row level security still applies inside it.
- Grants: each table gets exactly the privileges the app uses.
*/

create or replace function public.is_member(camp_id uuid)
returns boolean
language sql
security invoker
stable
set search_path = public
as $$
  select exists (
    select 1 from public.campaigns c
    where c.id = camp_id
      and (c.owner_id = auth.uid() or exists (
        select 1 from public.campaign_members m
        where m.campaign_id = c.id and m.user_id = auth.uid()))
      and not c.is_deleted
  );
$$;

-- profiles
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select to authenticated
  using (auth.uid() = id);
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles for insert to authenticated
  with check (auth.uid() = id);
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

-- campaigns
drop policy if exists "master full control of campaign" on public.campaigns;
create policy "master full control of campaign" on public.campaigns for all to authenticated
  using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "member reads campaign" on public.campaigns;
create policy "member reads campaign" on public.campaigns for select to authenticated
  using (exists (
    select 1 from public.campaign_members m
    where m.campaign_id = campaigns.id and m.user_id = auth.uid()
  ));

-- campaign_members
drop policy if exists "master manages members" on public.campaign_members;
create policy "master manages members" on public.campaign_members for all to authenticated
  using (exists (
    select 1 from public.campaigns c
    where c.id = campaign_id and c.owner_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.campaigns c
    where c.id = campaign_id and c.owner_id = auth.uid()
  ));
drop policy if exists "member reads own membership" on public.campaign_members;
create policy "member reads own membership" on public.campaign_members for select to authenticated
  using (user_id = auth.uid());

-- characters
drop policy if exists "campaign members read characters" on public.characters;
create policy "campaign members read characters" on public.characters for select to authenticated
  using (is_member(campaign_id));
drop policy if exists "players write own characters" on public.characters;
create policy "players write own characters" on public.characters for insert to authenticated
  with check (is_member(campaign_id) and user_id = auth.uid());
drop policy if exists "players update own characters" on public.characters;
create policy "players update own characters" on public.characters for update to authenticated
  using (is_member(campaign_id) and (user_id = auth.uid() or exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid())))
  with check (is_member(campaign_id));
drop policy if exists "master or owner delete characters" on public.characters;
create policy "master or owner delete characters" on public.characters for delete to authenticated
  using (user_id = auth.uid() or exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));

-- entities
drop policy if exists "campaign members read entities" on public.entities;
create policy "campaign members read entities" on public.entities for select to authenticated
  using (is_member(campaign_id));
drop policy if exists "master writes entities" on public.entities;
create policy "master writes entities" on public.entities for insert to authenticated
  with check (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));
drop policy if exists "master updates entities" on public.entities;
create policy "master updates entities" on public.entities for update to authenticated
  using (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()))
  with check (true);
drop policy if exists "master deletes entities" on public.entities;
create policy "master deletes entities" on public.entities for delete to authenticated
  using (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));

-- maps
drop policy if exists "campaign members read maps" on public.maps;
create policy "campaign members read maps" on public.maps for select to authenticated
  using (is_member(campaign_id));
drop policy if exists "master writes maps" on public.maps;
create policy "master writes maps" on public.maps for insert to authenticated
  with check (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));
drop policy if exists "master updates maps" on public.maps;
create policy "master updates maps" on public.maps for update to authenticated
  using (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()))
  with check (true);
drop policy if exists "master deletes maps" on public.maps;
create policy "master deletes maps" on public.maps for delete to authenticated
  using (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));

-- timeline_events
drop policy if exists "campaign members read timeline_events" on public.timeline_events;
create policy "campaign members read timeline_events" on public.timeline_events for select to authenticated
  using (is_member(campaign_id));
drop policy if exists "master writes timeline_events" on public.timeline_events;
create policy "master writes timeline_events" on public.timeline_events for insert to authenticated
  with check (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));
drop policy if exists "master updates timeline_events" on public.timeline_events;
create policy "master updates timeline_events" on public.timeline_events for update to authenticated
  using (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()))
  with check (true);
drop policy if exists "master deletes timeline_events" on public.timeline_events;
create policy "master deletes timeline_events" on public.timeline_events for delete to authenticated
  using (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));

-- sessions
drop policy if exists "campaign members read sessions" on public.sessions;
create policy "campaign members read sessions" on public.sessions for select to authenticated
  using (is_member(campaign_id));
drop policy if exists "master writes sessions" on public.sessions;
create policy "master writes sessions" on public.sessions for insert to authenticated
  with check (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));
drop policy if exists "master updates sessions" on public.sessions;
create policy "master updates sessions" on public.sessions for update to authenticated
  using (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()))
  with check (true);
drop policy if exists "master deletes sessions" on public.sessions;
create policy "master deletes sessions" on public.sessions for delete to authenticated
  using (exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));

-- homebrew
drop policy if exists "campaign members read homebrew" on public.homebrew;
create policy "campaign members read homebrew" on public.homebrew for select to authenticated
  using (is_member(campaign_id));
drop policy if exists "players write own homebrew" on public.homebrew;
create policy "players write own homebrew" on public.homebrew for insert to authenticated
  with check (is_member(campaign_id) and user_id = auth.uid());
drop policy if exists "players update own homebrew" on public.homebrew;
create policy "players update own homebrew" on public.homebrew for update to authenticated
  using (is_member(campaign_id) and (user_id = auth.uid() or exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid())))
  with check (is_member(campaign_id));
drop policy if exists "master or owner delete homebrew" on public.homebrew;
create policy "master or owner delete homebrew" on public.homebrew for delete to authenticated
  using (user_id = auth.uid() or exists (
    select 1 from public.campaigns c where c.id = campaign_id and c.owner_id = auth.uid()));

-- grants: authenticated only (sign-in required app)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.campaigns to authenticated;
grant select, insert, update, delete on public.characters to authenticated;
grant select, insert, update, delete on public.entities to authenticated;
grant select, insert, update, delete on public.maps to authenticated;
grant select, insert, update, delete on public.timeline_events to authenticated;
grant select, insert, update, delete on public.sessions to authenticated;
grant select, insert, update, delete on public.homebrew to authenticated;
grant select, insert, delete on public.campaign_members to authenticated;
grant select, insert, update on public.profiles to authenticated;
