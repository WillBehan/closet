-- Closet database. Paste into the Supabase SQL editor and run it.
-- Safe to run again: it never deletes or changes saved data.
-- Also turn off new sign-ups and anonymous sign-ins in the Authentication settings.

-- Keys are (user_id, id), so a backup can be restored into another account.
-- restrict: deleting a login must not delete its closet with it.
create table if not exists public.categories (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete restrict,
  id          uuid not null,
  name        text not null,
  position    integer not null,
  uses_hamper boolean not null default true,
  primary key (user_id, id),
  unique (user_id, name)
);

create table if not exists public.locations (
  user_id uuid not null default auth.uid() references auth.users (id) on delete restrict,
  id      uuid not null,
  name    text not null,
  primary key (user_id, id),
  unique (user_id, name)
);

create table if not exists public.items (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete restrict,
  id          uuid not null,
  category_id uuid not null,
  group_id    uuid not null,
  photo_id    uuid,
  color       text not null default '',
  brand       text not null default '',
  fit         text check (fit in ('loose', 'standard', 'tight')),
  gift_from   text not null default '',
  -- [{ "location_id": ..., "at": time it arrived }], oldest first; the last one is where it is now
  places      jsonb not null check (jsonb_typeof(places) = 'array' and jsonb_array_length(places) > 0),
  washed_at   timestamptz,
  gone_at     timestamptz,
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.outfits (
  user_id   uuid not null default auth.uid() references auth.users (id) on delete restrict,
  id        uuid not null,
  worn_on   date not null,
  item_ids  uuid[] not null,
  logged_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.fits (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete restrict,
  id       uuid not null,
  name     text not null,
  item_ids uuid[] not null,
  primary key (user_id, id)
);

-- Written last by setup and restore: the closet counts as set up once this row exists.
create table if not exists public.settings (
  user_id             uuid primary key default auth.uid() references auth.users (id) on delete restrict,
  current_location_id uuid not null
);

-- Signed-out visitors get nothing. Each account reaches only its own rows.
do $$
declare t text;
begin
  foreach t in array array['categories', 'locations', 'items', 'outfits', 'fits', 'settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "own rows only" on public.%I', t);
    execute format('create policy "own rows only" on public.%I for all to authenticated
      using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Photos: a private file area. Each account can only reach the folder named with its own id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg'])       -- 2 MB
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "own photos only" on storage.objects;
create policy "own photos only" on storage.objects for all to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
