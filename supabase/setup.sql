-- Closet database. Paste into the Supabase SQL editor and run it.
-- Safe to run again: it never deletes anything. The only saved rows it changes, once each, are the
-- clothing types (to make room for Pants and to add kinds) and the kind of pieces that already say it.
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

-- Added with the closet design. A blank style means the outfit was not saved from the outfit bar.
alter table public.items   add column if not exists description text not null default '';
alter table public.outfits add column if not exists style text check (style in ('everyday', 'elevated'));

-- Kinds inside a type, such as Jeans inside Pants. The first run fills in a few and sorts pieces whose
-- description already says their kind. Later runs change nothing here.
alter table public.items add column if not exists subtype text not null default '';
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'categories' and column_name = 'subtypes') then
    alter table public.categories add column subtypes jsonb not null default '[]' check (jsonb_typeof(subtypes) = 'array');
    update public.categories set subtypes = '["Jeans", "Sweatpants", "Golf Pants"]' where name = 'Pants';
    update public.categories set subtypes = '["Work Shirts", "Suits"]' where name = 'Work Shirts & Suits';
    update public.categories set subtypes = '["Ties", "Hats", "Belts"]' where name in ('Ties & Accessories', 'Accessories');
    update public.items i set subtype = k.kind
      from public.categories c, lateral jsonb_array_elements_text(c.subtypes) as k(kind)
      where c.user_id = i.user_id and c.id = i.category_id and i.subtype = ''
        and i.description ~* ('(^| )' || regexp_replace(k.kind, '(Tie|Hat|Belt|Shirt|Suit)s$', '\1') || '$');
  end if;
end $$;

-- Adds the Pants type to closets made before it existed, right after Golf Pants.
do $$
declare golf record;
begin
  for golf in
    select g.user_id, g.position as place from public.categories g
    where g.name = 'Golf Pants'
      and not exists (select 1 from public.categories p where p.user_id = g.user_id and p.name = 'Pants')
  loop
    update public.categories c set position = c.position + 1 where c.user_id = golf.user_id and c.position > golf.place;
    insert into public.categories (user_id, id, name, position, uses_hamper)
    values (golf.user_id, gen_random_uuid(), 'Pants', golf.place + 1, false);
  end loop;
end $$;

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
