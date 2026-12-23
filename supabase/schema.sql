-- TogetherTunes PostgreSQL / Supabase Schema
-- Strictly restricted to exactly two users: Shyam and Penguin.

create extension if not exists "pgcrypto";

-- 1. Users (exactly two allowed accounts)
create table if not exists public.users (
  id text primary key check (id in ('Shyam', 'Penguin')),
  display_name text not null,
  avatar_style text not null default 'violet',
  avatar_url text,
  bio text default '',
  password_hash text,
  password_changed_at bigint not null default 0,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Songs (synced from private Google Drive folder)
create table if not exists public.songs (
  id text primary key,
  source text not null check (source in ('drive', 'sample')),
  drive_file_id text unique,
  title text not null,
  artist text not null default 'Unknown Artist',
  album text not null default 'Single',
  category text not null default 'Favorites',
  mime_type text not null default 'audio/mpeg',
  format text not null default 'MP3',
  size_bytes bigint not null default 0,
  duration_sec double precision,
  has_thumbnail boolean not null default false,
  accent_from text not null default '#7c3aed',
  accent_to text not null default '#ec4899',
  play_count integer not null default 0,
  last_played_at timestamptz,
  added_by text references public.users(id),
  created_at timestamptz not null default now()
);

-- 3. Playlists
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text default '',
  is_system boolean not null default false,
  created_by text not null references public.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Playlist Songs (junction table preserving order)
create table if not exists public.playlist_songs (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  song_id text not null references public.songs(id) on delete cascade,
  position integer not null default 0,
  added_by text references public.users(id),
  added_at timestamptz not null default now(),
  primary key (playlist_id, song_id)
);

-- 5. Shared Playback State (singleton row id = 1)
create table if not exists public.playback_state (
  id integer primary key check (id = 1),
  song_id text references public.songs(id) on delete set null,
  playlist_id uuid references public.playlists(id) on delete set null,
  queue_song_ids jsonb not null default '[]'::jsonb,
  is_playing boolean not null default false,
  position_sec double precision not null default 0,
  position_updated_at bigint not null default (extract(epoch from now()) * 1000)::bigint,
  shuffle boolean not null default false,
  repeat_mode text not null default 'all' check (repeat_mode in ('off', 'all', 'one')),
  updated_by text references public.users(id),
  seq bigint not null default 1
);

-- 6. Chat Messages
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id text not null references public.users(id),
  recipient_id text not null references public.users(id),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  delivered_at timestamptz,
  read_at timestamptz
);

create index if not exists idx_chat_messages_created_at on public.chat_messages(created_at desc);

-- 7. Favorites (shared & per-user)
create table if not exists public.favorites (
  user_id text not null references public.users(id) on delete cascade,
  song_id text not null references public.songs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, song_id)
);

-- 8. Listening Sessions (shared listening duration tracker)
create table if not exists public.listening_sessions (
  id uuid primary key default gen_random_uuid(),
  song_id text references public.songs(id) on delete set null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_sec integer not null default 0,
  together boolean not null default false
);

-- Seed the two private users + default romantic playlist + playback row
insert into public.users (id, display_name, avatar_style, bio)
values
  ('Shyam', 'Shyam', 'violet', 'Always saving the best songs for us.'),
  ('Penguin', 'Penguin', 'rose', 'Listening from my favorite corner.')
on conflict (id) do nothing;

insert into public.playlists (id, name, description, is_system, created_by)
values ('00000000-0000-0000-0000-000000000001', 'Our Songs ❤️', 'Songs that feel like home.', true, 'Shyam')
on conflict (id) do nothing;

insert into public.playback_state (id)
values (1)
on conflict (id) do nothing;

-- ============================================================================
-- Row Level Security (RLS): strictly allow ONLY Shyam and Penguin
-- (Assumes Supabase Auth JWT claim app_metadata.pengi_user or matching email)
-- ============================================================================
create or replace function public.is_togethertunes_member()
returns boolean language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'tt_user', '') in ('Shyam', 'Penguin');
$$;

alter table public.users enable row level security;
alter table public.songs enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_songs enable row level security;
alter table public.playback_state enable row level security;
alter table public.chat_messages enable row level security;
alter table public.favorites enable row level security;
alter table public.listening_sessions enable row level security;

create policy "tt_users_read" on public.users for select using (public.is_togethertunes_member());
create policy "tt_users_update_self" on public.users for update using (
  public.is_togethertunes_member() and id = (auth.jwt() -> 'app_metadata' ->> 'tt_user')
);
create policy "tt_songs_all" on public.songs for all using (public.is_togethertunes_member()) with check (public.is_togethertunes_member());
create policy "tt_playlists_all" on public.playlists for all using (public.is_togethertunes_member()) with check (public.is_togethertunes_member());
create policy "tt_playlist_songs_all" on public.playlist_songs for all using (public.is_togethertunes_member()) with check (public.is_togethertunes_member());
create policy "tt_playback_all" on public.playback_state for all using (public.is_togethertunes_member()) with check (public.is_togethertunes_member());
create policy "tt_chat_select" on public.chat_messages for select using (public.is_togethertunes_member());
create policy "tt_chat_insert" on public.chat_messages for insert with check (
  public.is_togethertunes_member() and sender_id = (auth.jwt() -> 'app_metadata' ->> 'tt_user')
);
create policy "tt_chat_update_read" on public.chat_messages for update using (public.is_togethertunes_member());
create policy "tt_favorites_all" on public.favorites for all using (public.is_togethertunes_member()) with check (public.is_togethertunes_member());
create policy "tt_sessions_all" on public.listening_sessions for all using (public.is_togethertunes_member()) with check (public.is_togethertunes_member());
