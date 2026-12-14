-- Lock down EXECUTE on the mutating SECURITY DEFINER RPCs.
--
-- Problem: Postgres grants EXECUTE on new functions to PUBLIC, and Supabase's
-- default privileges also grant it to `anon` and `authenticated`. No migration
-- ever revoked it, so every RPC below was callable straight from PostgREST with
-- the public anon key:
--
--   * cancel_contract_v1, renegotiate_contract_balance and
--     update_contract_and_pending_payments_v1 carry the guard
--       `if auth.uid() is not null and not is_professor()`
--     which is skipped when there is no session (auth.uid() IS NULL), i.e. for
--     an unauthenticated anon-key call.
--   * concluir_aula_v2, issue_document_issuance_v1,
--     register_student_activity_streak and consume_rate_limit have no caller
--     check at all.
--   * accept_document_issuance trusts the caller-supplied p_student_id.
--
-- Fix: the application calls all eight exclusively through the service-role
-- client, after checking the session/role in the route. So only `service_role`
-- needs EXECUTE.
--
-- DEPLOY ORDER: ship the application change first (the `aceitar` and
-- `renegociar` routes now call these RPCs with the service-role client), THEN
-- run this migration. Running it against the old application code would break
-- contract acceptance and renegotiation.
--
-- Idempotent: safe to run more than once. Resolves functions by name so it
-- covers every overload that exists in the database.

do $$
declare
  fn regprocedure;
begin
  for fn in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'cancel_contract_v1',
        'renegotiate_contract_balance',
        'update_contract_and_pending_payments_v1',
        'concluir_aula_v2',
        'issue_document_issuance_v1',
        'register_student_activity_streak',
        'consume_rate_limit',
        'accept_document_issuance'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end
$$;

-- Trigger functions are never meant to be called directly either.
do $$
declare
  fn regprocedure;
begin
  for fn in
    select p.oid::regprocedure
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in (
        'handle_new_user',
        'prevent_role_self_escalation',
        'atualizar_contagem_aulas'
      )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
  end loop;
end
$$;

-- Stop future functions from being born executable by API roles. Anything that
-- should be callable from the client must be granted explicitly.
-- The PUBLIC default is global in Postgres and cannot be revoked per schema, so
-- that statement has no IN SCHEMA clause. Both apply to functions created by
-- the role running this migration (postgres in the Supabase SQL editor).
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

-- is_professor() is used inside RLS policies and must stay callable.
grant execute on function public.is_professor() to anon, authenticated, service_role;

-- Verification (run after applying; every row must show only service_role,
-- postgres and supabase roles — never anon/authenticated/PUBLIC):
--
--   select p.oid::regprocedure as fn, p.proacl
--   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--   where n.nspname = 'public' and p.prosecdef;
