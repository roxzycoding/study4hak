-- ============================================================================
-- 1. EXTENSIONS & ENUMS
-- ============================================================================
create extension if not exists "pgcrypto";

create type public.hak_subject as enum (
  'UNCO',   -- Unternehmensrechnung & Controlling
  'BW',         -- Betriebswirtschaft
  'RECHT',  -- Wirtschaftsrecht
  'WOS',        -- Volkswirtschaft
  'OTHER'
);

create type public.exercise_type as enum (
  'BOOKING',          -- CRW Buchungssatz (Soll / Haben / Betrag)
  'CASE',             -- BW / Recht Fallbeispiel
  'MULTIPLE_CHOICE'   -- Schnellcheck / Theoriefrage
);

-- ============================================================================
-- 2. TABLES
-- ============================================================================

-- User profiles synced with Supabase Auth
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  school_name text, -- optional (e.g., "BHAK Wien 10")
  grade smallint not null default 3 check (grade between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Study sets generated from uploaded notes or created manually
create table public.study_sets (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  subject public.hak_subject not null,
  grade smallint not null check (grade between 1 and 5),
  summary text not null,
  key_takeaways jsonb not null default '[]'::jsonb, -- Array of strings
  source_file_path text, -- Optional path in Supabase Storage bucket
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Flashcards belonging to a study set
create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  study_set_id uuid not null references public.study_sets(id) on delete cascade,
  front text not null,
  back text not null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

-- Practice exercises (CRW bookings, BW/Recht cases, MCQs)
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  study_set_id uuid not null references public.study_sets(id) on delete cascade,
  type public.exercise_type not null,
  prompt text not null,
  solution_json jsonb not null, -- Structured solution (debit, credit, amount, explanation)
  created_at timestamptz not null default now()
);

-- Student practice history & error tracking ("Meine Stolperfallen")
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  user_answer jsonb not null,
  is_correct boolean not null,
  error_category text, -- e.g., 'KONTO_SEITE', 'STEUER', 'BETRAG', 'KONTENWAHL', 'KEINER'
  feedback text not null,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. INDEXES FOR FAST FILTERING
-- ============================================================================
create index idx_study_sets_author on public.study_sets(author_id);
create index idx_study_sets_browse on public.study_sets(subject, grade) where is_public = true;
create index idx_flashcards_set on public.flashcards(study_set_id, position);
create index idx_exercises_set on public.exercises(study_set_id);
create index idx_attempts_user_mistakes on public.attempts(user_id, is_correct, created_at desc);

-- ============================================================================
-- 4. TRIGGERS (AUTO-PROFILE & UPDATED_AT)
-- ============================================================================

-- Automatically update updated_at timestamp
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.handle_updated_at();

create trigger set_study_sets_updated_at
  before update on public.study_sets
  for each row execute function public.handle_updated_at();

-- Automatically create a profile row when a new user signs up via Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.study_sets enable row level security;
alter table public.flashcards enable row level security;
alter table public.exercises enable row level security;
alter table public.attempts enable row level security;

-- PROFILES: Users can view and update only their own profile
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

-- STUDY SETS: View own sets or public sets; create/edit/delete only own sets
create policy "View own or public study sets"
  on public.study_sets for select
  using (auth.uid() = author_id or is_public = true);

create policy "Insert own study sets"
  on public.study_sets for insert
  with check (auth.uid() = author_id);

create policy "Update own study sets"
  on public.study_sets for update
  using (auth.uid() = author_id);

create policy "Delete own study sets"
  on public.study_sets for delete
  using (auth.uid() = author_id);

-- FLASHCARDS: Access mirrors parent study_set
create policy "View flashcards of accessible study sets"
  on public.flashcards for select
  using (
    exists (
      select 1 from public.study_sets s
      where s.id = flashcards.study_set_id
        and (s.author_id = auth.uid() or s.is_public = true)
    )
  );

create policy "Manage flashcards of own study sets"
  on public.flashcards for all
  using (
    exists (
      select 1 from public.study_sets s
      where s.id = flashcards.study_set_id
        and s.author_id = auth.uid()
    )
  );

-- EXERCISES: Access mirrors parent study_set
create policy "View exercises of accessible study sets"
  on public.exercises for select
  using (
    exists (
      select 1 from public.study_sets s
      where s.id = exercises.study_set_id
        and (s.author_id = auth.uid() or s.is_public = true)
    )
  );

create policy "Manage exercises of own study sets"
  on public.exercises for all
  using (
    exists (
      select 1 from public.study_sets s
      where s.id = exercises.study_set_id
        and s.author_id = auth.uid()
    )
  );

-- ATTEMPTS: Strictly private to each student
create policy "Users can view own attempts"
  on public.attempts for select
  using (auth.uid() = user_id);

create policy "Users can insert own attempts"
  on public.attempts for insert
  with check (auth.uid() = user_id);

-- ============================================================================
-- 6. STORAGE BUCKET FOR UPLOADED NOTES (PDFs & PHOTOS)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('study-uploads', 'study-uploads', false)
on conflict (id) do nothing;

create policy "Users can upload own files"
  on storage.objects for insert
  with check (
    bucket_id = 'study-uploads'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can read own files"
  on storage.objects for select
  using (
    bucket_id = 'study-uploads'
    and auth.uid()::text = (storage.foldername(name))[1]
  );