-- Phase 3: single-use grading of placement test modules.
--
-- DEPLOY ORDER: either order works. Until this table exists the application
-- grades modules without the single-use guarantee (and logs it); once it
-- exists, each module token is graded exactly once.
--
-- Idempotent: safe to run more than once.
--
-- Why: grading returned a fresh score for every call, so a student could
-- resubmit one module with a single answer changed each time and read the
-- answer key off the score. The first result per token is now stored and
-- replayed. Only a hash of the token is kept, never the answer key.

create table if not exists public.placement_module_grades (
  token_hash text primary key,
  student_id uuid not null references public.profiles(id) on delete cascade,
  module text not null,
  score integer not null check (score >= 0),
  total integer not null check (total >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_placement_module_grades_student_id
  on public.placement_module_grades (student_id, created_at desc);

-- Server-only table: RLS on with no policies, and no API-role privileges.
alter table public.placement_module_grades enable row level security;
revoke all on public.placement_module_grades from public, anon, authenticated;
grant select, insert, delete on public.placement_module_grades to service_role;

-- Rows are only useful while a test is in progress (tokens expire in 3 hours).
delete from public.placement_module_grades where created_at < now() - interval '30 days';
