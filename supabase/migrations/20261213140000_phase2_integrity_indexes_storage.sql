-- Phase 2: integrity constraints, indexes, policy scope and homework storage.
--
-- DEPLOY ORDER: ship the application change first (homework uploads now go
-- through the server with the service-role client), THEN run this migration.
-- Running it against the old application code would make homework uploads fail.
--
-- Idempotent: safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. is_professor() is evaluated by almost every RLS policy. Declared VOLATILE
--    (the default) it cannot be cached within a statement. It only reads.
-- ---------------------------------------------------------------------------
alter function public.is_professor() stable;

-- ---------------------------------------------------------------------------
-- 2. planos and recessos were readable without a session (`using (true)` with
--    no role). Nothing public needs them.
-- ---------------------------------------------------------------------------
drop policy if exists "planos_read_all" on public.planos;
create policy "planos_read_all" on public.planos
  for select to authenticated using (true);

drop policy if exists "recessos_select_policy" on public.recessos;
create policy "recessos_select_policy" on public.recessos
  for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- 3. Indexes for the queries the dashboards and crons run on every load.
-- ---------------------------------------------------------------------------
create index if not exists idx_aulas_data_hora on public.aulas (data_hora);
create index if not exists idx_aulas_contrato_status on public.aulas (contrato_id, status);
create index if not exists idx_pagamentos_status_vencimento on public.pagamentos (status, data_vencimento);
create index if not exists idx_pagamentos_contrato_parcela on public.pagamentos (contrato_id, parcela_num);
create index if not exists idx_flashcards_aluno_next_review on public.flashcards (aluno_id, next_review);

-- Foreign keys without a covering index (slow deletes and joins).
create index if not exists idx_atividades_created_by on public.atividades (created_by);
create index if not exists idx_contract_cancellations_cancelled_by on public.contract_cancellations (cancelled_by);
create index if not exists idx_contract_credit_applications_applied_by on public.contract_credit_applications (applied_by);
create index if not exists idx_contract_credit_applications_source_contract_id on public.contract_credit_applications (source_contract_id);
create index if not exists idx_payment_cancellation_entries_student_id on public.payment_cancellation_entries (student_id);
create index if not exists idx_placement_invites_created_by on public.placement_invites (created_by);
create index if not exists idx_pricing_adjustments_created_by on public.pricing_adjustments (created_by);
create index if not exists idx_pricing_settings_updated_by on public.pricing_settings (updated_by);

-- ---------------------------------------------------------------------------
-- 4. Values the application assumes but the database did not enforce.
--    Added NOT VALID and validated separately so a bad legacy row produces a
--    clear error on the VALIDATE line instead of a failed ALTER.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'contratos_dia_vencimento_check') then
    alter table public.contratos
      add constraint contratos_dia_vencimento_check
      check (dia_vencimento is null or dia_vencimento between 1 and 31) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'contratos_desconto_percentual_check') then
    alter table public.contratos
      add constraint contratos_desconto_percentual_check
      check (desconto_percentual is null or desconto_percentual between 0 and 100) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'contratos_desconto_valor_check') then
    alter table public.contratos
      add constraint contratos_desconto_valor_check
      check (desconto_valor is null or desconto_valor >= 0) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'contratos_aulas_contagem_check') then
    alter table public.contratos
      add constraint contratos_aulas_contagem_check
      check (aulas_totais >= 0 and aulas_dadas >= 0 and aulas_restantes >= 0) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'contratos_valor_check') then
    alter table public.contratos
      add constraint contratos_valor_check
      check (valor is null or valor >= 0) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'pagamentos_valor_check') then
    alter table public.pagamentos
      add constraint pagamentos_valor_check
      check (valor >= 0) not valid;
  end if;

  -- A paid instalment always has a payment date.
  if not exists (select 1 from pg_constraint where conname = 'pagamentos_pago_tem_data_check') then
    alter table public.pagamentos
      add constraint pagamentos_pago_tem_data_check
      check (status <> 'pago' or data_pagamento is not null) not valid;
  end if;
end;
$$;

alter table public.contratos validate constraint contratos_dia_vencimento_check;
alter table public.contratos validate constraint contratos_desconto_percentual_check;
alter table public.contratos validate constraint contratos_desconto_valor_check;
alter table public.contratos validate constraint contratos_aulas_contagem_check;
alter table public.contratos validate constraint contratos_valor_check;
alter table public.pagamentos validate constraint pagamentos_valor_check;
alter table public.pagamentos validate constraint pagamentos_pago_tem_data_check;

-- An empty string is not "no calendar event": the column is UNIQUE, so two
-- lessons without an event collided on ''.
update public.aulas set google_event_id = null where google_event_id = '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'aulas_google_event_id_not_blank_check') then
    alter table public.aulas
      add constraint aulas_google_event_id_not_blank_check
      check (google_event_id is null or btrim(google_event_id) <> '');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Homework attachments (students' exercises, may contain personal data).
--
--    The bucket was PUBLIC: anyone with a file URL could read it, and any
--    signed-in user could upload to or overwrite any path. The application
--    already serves these files through short-lived signed URLs created on the
--    server, and uploads now go through the server as well, so no client-side
--    access is needed at all.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'homework-exercises',
  'homework-exercises',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public Access" on storage.objects;
drop policy if exists "Auth Upload" on storage.objects;
drop policy if exists "Auth Update" on storage.objects;

-- placement-audio stays public on purpose: it only holds generated listening
-- clips for the placement test, with no personal data.
