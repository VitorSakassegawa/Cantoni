-- Teacher-only lesson text: students could read it straight from the API.
--
-- aulas_select_policy is row-level: it gives a student the whole row of their own
-- lessons, including class_notes (Google Meet transcript and the teacher's notes)
-- and the corrections / error-pattern sections inside ai_summary_pt/en. The app
-- hides them, but a direct PostgREST call with the student's session does not.
--
-- Students and professors share the `authenticated` role, so the three columns are
-- no longer readable by any signed-in session. The server reads them with the
-- service role, after checking who is asking. Writing them is unchanged (the
-- UPDATE policy already restricts it to the professor).
--
-- DEPLOY ORDER: ship the application change first, THEN run this migration. The
-- previous code asks for `select *` on aulas with the user's session, and that
-- fails with "permission denied" once these columns are locked.
--
-- From here on a NEW column of public.aulas is not readable by signed-in users
-- until it is granted: grant select (new_column) on public.aulas to authenticated;
--
-- Idempotent: safe to run more than once.
-- Rollback: grant select on public.aulas to anon, authenticated;

do $$
declare
  readable_columns text;
begin
  select string_agg(quote_ident(attname), ', ' order by attnum)
    into readable_columns
  from pg_attribute
  where attrelid = 'public.aulas'::regclass
    and attnum > 0
    and not attisdropped
    and attname not in ('class_notes', 'ai_summary_pt', 'ai_summary_en');

  -- Revoking the table privilege also clears every column-level SELECT.
  revoke select on public.aulas from public, anon, authenticated;
  execute format('grant select (%s) on public.aulas to anon, authenticated', readable_columns);
end
$$;
