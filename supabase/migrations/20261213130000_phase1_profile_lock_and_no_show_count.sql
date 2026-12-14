-- Phase 1 hardening: student profile columns, placement results, no-show count.
--
-- DEPLOY ORDER: ship the application change first (the placement test now saves
-- its result with the service-role client), THEN run this migration. Running it
-- against the old application code would make finishing a placement test fail.
--
-- Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Students could update almost any column of their own profile.
--
-- profiles_update_policy is row-level only and the existing trigger locked just
-- `role`. A student could call PostgREST directly and set cefr_level, nivel,
-- placement_test_completed (unlimited AI placement retakes), streak counters,
-- the plaintext cpf column, or email (used as the recipient of school emails).
-- The trigger now locks every column a student has no business writing. The
-- function keeps its name so the existing trigger trg_lock_profile_role keeps
-- pointing at it.
-- ---------------------------------------------------------------------------
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service-role calls (auth.uid() is null) and professors may change anything.
  if (select auth.uid()) is null or is_professor() then
    return new;
  end if;

  -- A student editing their own row may only change: full_name, phone,
  -- birth_date, cpf_encrypted, cpf_last4. Everything else is managed by the
  -- school or by server-side code.
  if new.role is distinct from old.role then
    raise exception 'Alteração de papel (role) não permitida' using errcode = '42501';
  end if;

  if new.email is distinct from old.email
     or new.nivel is distinct from old.nivel
     or new.tipo_aula is distinct from old.tipo_aula
     or new.cefr_level is distinct from old.cefr_level
     or new.placement_test_completed is distinct from old.placement_test_completed
     or new.streak_count is distinct from old.streak_count
     or new.best_streak is distinct from old.best_streak
     or new.last_activity_date is distinct from old.last_activity_date
     or new.data_inscricao is distinct from old.data_inscricao
     or new.created_at is distinct from old.created_at
     -- The legacy plaintext CPF column may only be cleared, never written.
     or (new.cpf is distinct from old.cpf and new.cpf is not null)
  then
    raise exception 'Alteração de campo protegido do perfil não permitida' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_lock_profile_role on public.profiles;
create trigger trg_lock_profile_role
  before update on public.profiles
  for each row
  execute function public.prevent_role_self_escalation();

revoke all on function public.prevent_role_self_escalation() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Students could insert forged placement results for themselves.
-- Results are now written only by the server (service role) or a professor.
-- ---------------------------------------------------------------------------
drop policy if exists "placement_results_insert_policy" on placement_results;
create policy "placement_results_insert_policy" on placement_results for insert with check (is_professor());

-- ---------------------------------------------------------------------------
-- 3. A no-show ('falta') did not durably consume a lesson credit.
--
-- The trigger recounted only status = 'dada' on every aulas write, so the
-- manual +1/-1 done when a no-show was registered was erased by the next
-- update of that lesson. The student had already been told a credit was used.
-- ---------------------------------------------------------------------------
create or replace function public.atualizar_contagem_aulas()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- A no-show ('falta') consumes the credit exactly like a given lesson.
  update contratos
  set aulas_dadas = (
        select count(*) from aulas
        where contrato_id = new.contrato_id and status in ('dada', 'falta')
      ),
      aulas_restantes = greatest(0, aulas_totais - (
        select count(*) from aulas
        where contrato_id = new.contrato_id and status in ('dada', 'falta')
      ))
  where id = new.contrato_id;
  return new;
end;
$$;

revoke all on function public.atualizar_contagem_aulas() from public, anon, authenticated;

-- Bring existing contracts in line with the corrected rule.
update contratos c
set aulas_dadas = s.consumed,
    aulas_restantes = greatest(0, c.aulas_totais - s.consumed)
from (
  select contrato_id, count(*) filter (where status in ('dada', 'falta')) as consumed
  from aulas
  group by contrato_id
) s
where s.contrato_id = c.id
  and (c.aulas_dadas is distinct from s.consumed
       or c.aulas_restantes is distinct from greatest(0, c.aulas_totais - s.consumed));
