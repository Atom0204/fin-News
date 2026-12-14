-- Run this once in your Supabase project's SQL Editor (https://supabase.com/dashboard)

create table if not exists public.user_preferences (
  profile_key text primary key,
  preferences jsonb not null,
  theme text not null default 'light',
  updated_at timestamptz not null default now()
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  profile_key text not null default 'owner',
  title text not null default '',
  content text not null default '',
  links jsonb not null default '[]'::jsonb,
  image_paths jsonb not null default '[]'::jsonb,
  tags jsonb not null default '[]'::jsonb,
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notes_profile_pinned_updated
  on public.notes (profile_key, is_pinned desc, updated_at desc);

create table if not exists public.news_cache (
  cache_key text primary key,
  candidate_fingerprint text not null default '',
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- Create private storage bucket for pasted note screenshots/images (5 MB limit)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'note-images',
  'note-images',
  false,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;
