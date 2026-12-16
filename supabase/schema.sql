-- ============================================================
-- Cantoni English School - Supabase schema snapshot
-- ============================================================

create extension if not exists pgcrypto;

-- PROFILES
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'aluno' check (role in ('professor', 'aluno')),
  full_name text not null,
  email text unique not null,
  phone text,
  cpf text,
  cpf_encrypted text,
  cpf_last4 text,
  birth_date date,
  data_inscricao date,
  nivel text check (nivel in ('iniciante', 'basico', 'intermediario', 'avancado', 'conversacao', 'certificado')),
  tipo_aula text check (tipo_aula in ('regular', 'conversacao', 'certificado')),
  cefr_level text default 'A1' check (cefr_level in ('A1', 'A2', 'B1', 'B2', 'C1')),
  streak_count integer default 0,
  best_streak integer default 0,
  last_activity_date date,
  placement_test_completed boolean default false,
  created_at timestamptz not null default now()
);

-- PLANOS
create table if not exists planos (
  id serial primary key,
  freq_semana integer check (freq_semana in (1, 2)),
  aulas_totais integer not null,
  remarca_max_mes integer not null,
  descricao text
);

insert into planos (freq_semana, aulas_totais, remarca_max_mes, descricao)
values
  (1, 20, 1, 'Plano 1x por semana - 20 aulas/semestre, 1 remarcacao gratuita/mes'),
  (2, 40, 2, 'Plano 2x por semana - 40 aulas/semestre, 2 remarcacoes gratuitas/mes')
on conflict do nothing;

-- CONTRATOS
create table if not exists contratos (
  id serial primary key,
  aluno_id uuid not null references profiles(id) on delete cascade,
  plano_id integer references planos(id),
  data_inicio date not null,
  data_fim date not null,
  semestre text check (semestre in ('jan-jun', 'jul-dez', 'jan-jul', 'aug-dez', 'ago-dez')),
  ano integer not null,
  aulas_totais integer not null,
  aulas_dadas integer not null default 0,
  aulas_restantes integer not null,
  status text not null default 'ativo' check (status in ('ativo', 'vencido', 'cancelado', 'inativo')),
  status_financeiro text not null default 'em_dia' check (status_financeiro in ('em_dia', 'pendente')),
  livro_atual text,
  nivel_atual text,
  horario text,
  valor numeric(10, 2),
  dia_vencimento integer,
  forma_pagamento text,
  tipo_contrato text not null default 'semestral' check (tipo_contrato in ('mensal', 'bimestral', 'trimestral', 'semestral', 'anual', 'ad-hoc')),
  desconto_valor numeric(10, 2) not null default 0,
  desconto_percentual numeric(5, 2) not null default 0,
  loyalty_discount_percent numeric(5, 2) not null default 0,
  dias_da_semana integer[],
  created_at timestamptz not null default now()
);

-- AULAS
create table if not exists aulas (
  id serial primary key,
  contrato_id integer not null references contratos(id) on delete cascade,
  google_event_id text unique,
  data_hora timestamptz not null,
  duracao_minutos integer not null default 45,
  status text not null default 'agendada' check (
    status in (
      'agendada',
      'confirmada',
      'dada',
      'falta',
      'cancelada',
      'remarcada',
      'pendente_remarcacao',
      'pendente_remarcacao_rejeitada'
    )
  ),
  aviso_horas_antecedencia numeric,
  remarcada_de integer references aulas(id),
  meet_link text,
  homework text,
  has_homework boolean not null default true,
  homework_completed boolean not null default false,
  reminder_sent boolean not null default false,
  homework_type text check (homework_type in ('regular', 'esl_brains', 'evolve')),
  homework_link text,
  homework_due_date timestamptz,
  homework_image_url text,
  class_notes text,
  ai_summary_sent boolean not null default false,
  ai_summary_pt text,
  ai_summary_en text,
  vocabulary_json jsonb,
  data_hora_solicitada timestamptz,
  justificativa_professor text,
  motivo_remarcacao text,
  is_bonus boolean not null default false,
  created_at timestamptz not null default now()
);

-- REMARCACOES
create table if not exists remarcacoes_mes (
  id serial primary key,
  aluno_id uuid not null references profiles(id) on delete cascade,
  mes date not null,
  quantidade integer not null default 0,
  unique (aluno_id, mes)
);

-- PAGAMENTOS
create table if not exists pagamentos (
  id serial primary key,
  contrato_id integer not null references contratos(id) on delete cascade,
  parcela_num integer check (parcela_num >= 1),
  valor numeric(10, 2) not null,
  data_vencimento date not null,
  data_pagamento date,
  forma text check (forma in ('pix', 'cartao', 'dinheiro', 'boleto', 'credit_card', 'debit_card')),
  mercadopago_id text unique,
  mercadopago_status text,
  mercadopago_payment_method text,
  pix_qrcode_base64 text,
  pix_copia_cola text,
  status text not null default 'pendente' check (status in ('pendente', 'pago', 'atrasado', 'vencido')),
  email_enviado boolean not null default false,
  lembrete_enviado boolean not null default false,
  created_at timestamptz not null default now()
);

-- RECESSOS
create table if not exists recessos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  data_inicio date not null,
  data_fim date not null,
  tipo text not null check (tipo in ('recesso', 'feriado', 'ferias')),
  criado_por uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- FLASHCARDS
create table if not exists flashcards (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references profiles(id) on delete cascade,
  word text not null,
  translation text not null,
  example text,
  interval integer not null default 0,
  repetitions integer not null default 0,
  ease_factor numeric(4, 2) not null default 2.5,
  lapses integer not null default 0,
  next_review timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- AVALIACOES
create table if not exists avaliacoes_habilidades (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references profiles(id) on delete cascade,
  contrato_id integer references contratos(id) on delete set null,
  mes_referencia date not null,
  speaking integer not null check (speaking between 1 and 10),
  listening integer not null check (listening between 1 and 10),
  reading integer not null check (reading between 1 and 10),
  writing integer not null check (writing between 1 and 10),
  comentarios text,
  created_at timestamptz not null default now(),
  unique (aluno_id, mes_referencia)
);

-- PLACEMENT RESULTS
create table if not exists placement_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles(id) on delete cascade,
  cefr_level text not null check (cefr_level in ('A1', 'A2', 'B1', 'B2', 'C1')),
  score integer not null,
  total_questions integer not null,
  answers jsonb not null,
  insights text,
  created_at timestamptz not null default now()
);

create table if not exists activity_logs (
  id bigserial primary key,
  actor_user_id uuid references profiles(id) on delete set null,
  target_user_id uuid references profiles(id) on delete set null,
  contract_id integer references contratos(id) on delete set null,
  lesson_id integer references aulas(id) on delete set null,
  payment_id integer references pagamentos(id) on delete set null,
  event_type text not null,
  title text not null,
  description text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'success')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists auth_rate_limits (
  scope text not null,
  identifier text not null,
  attempt_count integer not null default 0,
  window_started_at timestamptz not null default now(),
  last_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (scope, identifier)
);

create table if not exists contract_addenda (
  id bigserial primary key,
  contract_id integer not null references contratos(id) on delete cascade,
  created_by uuid references profiles(id) on delete set null,
  previous_total_value numeric(10, 2) not null,
  paid_value numeric(10, 2) not null default 0,
  previous_open_value numeric(10, 2) not null default 0,
  new_open_value numeric(10, 2) not null,
  previous_open_installments integer not null default 0,
  new_open_installments integer not null,
  previous_payment_method text,
  new_payment_method text,
  previous_due_day integer,
  new_due_day integer,
  first_due_date date not null,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists contract_cancellations (
  id bigserial primary key,
  contract_id integer not null references contratos(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  cancelled_by uuid references profiles(id) on delete set null,
  effective_date date not null,
  reason_code text not null,
  reason_label text not null,
  reason_details text,
  notes text,
  lesson_action text not null check (lesson_action in ('auto_cancel_future', 'keep_future_for_review')),
  outstanding_action text not null check (outstanding_action in ('keep_open_balance', 'waive_open_balance')),
  credit_action text not null check (credit_action in ('no_credit', 'refund_manual', 'convert_to_credit')),
  paid_amount numeric(10, 2) not null default 0,
  consumed_value numeric(10, 2) not null default 0,
  outstanding_value numeric(10, 2) not null default 0,
  credit_value numeric(10, 2) not null default 0,
  completed_lessons integer not null default 0,
  future_lessons_cancelled integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists payment_cancellation_entries (
  id bigserial primary key,
  contract_cancellation_id bigserial references contract_cancellations(id) on delete cascade,
  contract_id integer not null references contratos(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  original_payment_id integer,
  parcela_num integer,
  original_status text,
  original_amount numeric(10, 2) not null default 0,
  original_due_date date,
  original_payment_method text,
  cancellation_reason text not null default 'contract_cancellation',
  created_at timestamptz not null default now()
);

create table if not exists contract_credit_applications (
  id bigserial primary key,
  source_cancellation_id bigint not null references contract_cancellations(id) on delete cascade,
  source_contract_id integer not null references contratos(id) on delete cascade,
  target_contract_id integer not null references contratos(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  applied_amount numeric(10, 2) not null check (applied_amount > 0),
  applied_by uuid references profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists document_issuances (
  id bigserial primary key,
  contract_id integer not null references contratos(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  kind text not null check (kind in ('contract', 'enrollment_declaration', 'cancellation_notice')),
  version integer not null,
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  content_hash text not null default '',
  status text not null default 'issued' check (status in ('issued', 'accepted', 'superseded')),
  requires_acceptance boolean not null default false,
  issued_by uuid references profiles(id) on delete set null,
  accepted_by uuid references profiles(id) on delete set null,
  accepted_name text,
  accepted_version integer,
  acceptance_ip text,
  acceptance_user_agent text,
  external_signature_status text not null default 'internal_only' check (
    external_signature_status in (
      'internal_only',
      'pending_external_signature',
      'sent_to_provider',
      'signed_externally'
    )
  ),
  external_signature_notes text,
  external_signature_sent_at timestamptz,
  external_signed_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (contract_id, kind, version)
);

create index if not exists idx_aulas_contrato_id on aulas (contrato_id);
create index if not exists idx_aulas_remarcada_de on aulas (remarcada_de);
create index if not exists idx_contract_cancellations_contract_id on contract_cancellations (contract_id);
create index if not exists idx_contract_cancellations_student_id on contract_cancellations (student_id);
create index if not exists idx_payment_cancellation_entries_contract_id on payment_cancellation_entries (contract_id);
create index if not exists idx_payment_cancellation_entries_cancellation_id on payment_cancellation_entries (contract_cancellation_id);
create index if not exists idx_contract_credit_applications_target_contract_id on contract_credit_applications (target_contract_id);
create index if not exists idx_contract_credit_applications_source_cancellation_id on contract_credit_applications (source_cancellation_id);
create index if not exists idx_contract_credit_applications_student_id on contract_credit_applications (student_id);
create index if not exists idx_avaliacoes_habilidades_contrato_id on avaliacoes_habilidades (contrato_id);
create index if not exists idx_activity_logs_actor_user_id on activity_logs (actor_user_id);
create index if not exists idx_activity_logs_target_user_id on activity_logs (target_user_id);
create index if not exists idx_activity_logs_contract_id on activity_logs (contract_id);
create index if not exists idx_activity_logs_lesson_id on activity_logs (lesson_id);
create index if not exists idx_activity_logs_payment_id on activity_logs (payment_id);
create index if not exists idx_activity_logs_created_at on activity_logs (created_at desc);
create index if not exists idx_auth_rate_limits_last_attempt_at on auth_rate_limits (last_attempt_at desc);
create index if not exists idx_contract_addenda_contract_id on contract_addenda (contract_id, created_at desc);
create index if not exists idx_contract_addenda_created_by on contract_addenda (created_by);
create index if not exists idx_contratos_aluno_id on contratos (aluno_id);
create index if not exists idx_contratos_plano_id on contratos (plano_id);
create index if not exists idx_document_issuances_contract_kind on document_issuances (contract_id, kind, version desc);
create index if not exists idx_document_issuances_issued_by on document_issuances (issued_by);
create index if not exists idx_document_issuances_accepted_by on document_issuances (accepted_by);
create index if not exists idx_document_issuances_student_id on document_issuances (student_id, created_at desc);
create index if not exists idx_flashcards_aluno_id on flashcards (aluno_id);
create index if not exists idx_pagamentos_contrato_id on pagamentos (contrato_id);
create index if not exists idx_placement_results_student_id on placement_results (student_id);
create index if not exists idx_recessos_criado_por on recessos (criado_por);

-- ============================================================
-- RLS
-- ============================================================

alter table profiles enable row level security;
alter table planos enable row level security;
alter table contratos enable row level security;
alter table aulas enable row level security;
alter table remarcacoes_mes enable row level security;
alter table pagamentos enable row level security;
alter table recessos enable row level security;
alter table flashcards enable row level security;
alter table avaliacoes_habilidades enable row level security;
alter table placement_results enable row level security;
alter table activity_logs enable row level security;
alter table auth_rate_limits enable row level security;
alter table contract_addenda enable row level security;
alter table contract_cancellations enable row level security;
alter table payment_cancellation_entries enable row level security;
alter table contract_credit_applications enable row level security;
alter table document_issuances enable row level security;

create or replace function is_professor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from profiles
    where id = (select auth.uid()) and role = 'professor'
  );
$$;

create or replace function accept_document_issuance(
  p_issuance_id bigint,
  p_student_id uuid,
  p_acceptance_name text,
  p_acceptance_ip text default null,
  p_acceptance_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_issuance document_issuances%rowtype;
begin
  select *
  into v_issuance
  from document_issuances
  where id = p_issuance_id
  for update;

  if not found then
    raise exception 'Documento não encontrado';
  end if;

  if v_issuance.student_id <> p_student_id then
    raise exception 'Sem permissão para aceitar este documento';
  end if;

  if not v_issuance.requires_acceptance then
    raise exception 'Este documento não exige aceite';
  end if;

  if v_issuance.status = 'accepted' then
    return;
  end if;

  update document_issuances
  set status = 'accepted',
      accepted_by = p_student_id,
      accepted_name = coalesce(nullif(trim(p_acceptance_name), ''), accepted_name),
      accepted_version = version,
      acceptance_ip = coalesce(nullif(trim(p_acceptance_ip), ''), acceptance_ip),
      acceptance_user_agent = coalesce(nullif(trim(p_acceptance_user_agent), ''), acceptance_user_agent),
      accepted_at = now()
  where id = p_issuance_id;

  update document_issuances
  set status = 'superseded'
  where contract_id = v_issuance.contract_id
    and kind = v_issuance.kind
    and id <> p_issuance_id
    and status = 'accepted';
end;
$$;

create or replace function consume_rate_limit(
  p_scope text,
  p_identifier text,
  p_max_attempts integer,
  p_window_seconds integer
)
returns table (
  allowed boolean,
  attempts integer,
  retry_after_seconds integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_window interval := make_interval(secs => greatest(p_window_seconds, 1));
  v_row auth_rate_limits%rowtype;
begin
  if p_scope is null or p_identifier is null then
    return query select false, 0, 0;
    return;
  end if;

  insert into auth_rate_limits as rl (
    scope,
    identifier,
    attempt_count,
    window_started_at,
    last_attempt_at
  )
  values (p_scope, p_identifier, 1, v_now, v_now)
  on conflict (scope, identifier) do update
  set attempt_count = case
        when rl.window_started_at <= v_now - v_window then 1
        when rl.attempt_count < p_max_attempts then rl.attempt_count + 1
        else rl.attempt_count
      end,
      window_started_at = case
        when rl.window_started_at <= v_now - v_window then v_now
        else rl.window_started_at
      end,
      last_attempt_at = v_now
  returning *
  into v_row;

  if v_row.window_started_at <= v_now - v_window then
    return query select true, 1, 0;
    return;
  end if;

  if v_row.attempt_count > p_max_attempts then
    v_row.attempt_count := p_max_attempts;
  end if;

  if v_row.attempt_count < p_max_attempts then
    return query select true, v_row.attempt_count, 0;
    return;
  end if;

  if v_row.attempt_count = 1 and p_max_attempts = 1 then
    return query select true, v_row.attempt_count, 0;
    return;
  end if;

  if v_row.last_attempt_at = v_now and v_row.attempt_count = p_max_attempts then
    if v_row.window_started_at = v_now then
      return query select true, v_row.attempt_count, 0;
      return;
    end if;
  end if;

  if v_row.attempt_count >= p_max_attempts and v_row.window_started_at > v_now - v_window then
    if v_row.last_attempt_at = v_now and v_row.attempt_count = p_max_attempts then
      return query select true, v_row.attempt_count, 0;
      return;
    end if;

    return query
      select
        false,
        v_row.attempt_count,
        greatest(0, ceil(extract(epoch from ((v_row.window_started_at + v_window) - v_now)))::integer);
    return;
  end if;

  return query select true, v_row.attempt_count, 0;
end;
$$;

create policy "planos_read_all" on planos for select to authenticated using (true);

create policy "profiles_select_policy" on profiles for select using (is_professor() or id = (select auth.uid()));
create policy "profiles_insert_professor_policy" on profiles for insert with check (is_professor());
create policy "profiles_update_policy" on profiles for update using (is_professor() or id = (select auth.uid())) with check (is_professor() or id = (select auth.uid()));
create policy "profiles_delete_professor_policy" on profiles for delete using (is_professor());

create policy "contratos_select_policy" on contratos for select using (is_professor() or aluno_id = (select auth.uid()));
create policy "contratos_insert_professor_policy" on contratos for insert with check (is_professor());
create policy "contratos_update_professor_policy" on contratos for update using (is_professor()) with check (is_professor());
create policy "contratos_delete_professor_policy" on contratos for delete using (is_professor());

create policy "aulas_select_policy" on aulas for select using (
  is_professor() or contrato_id in (
    select c.id
    from contratos c
    where c.aluno_id = (select auth.uid())
  )
);
create policy "aulas_insert_professor_policy" on aulas for insert with check (is_professor());
create policy "aulas_update_professor_policy" on aulas for update using (is_professor()) with check (is_professor());
create policy "aulas_delete_professor_policy" on aulas for delete using (is_professor());

create policy "remarcacoes_select_policy" on remarcacoes_mes for select using (is_professor() or aluno_id = (select auth.uid()));
create policy "remarcacoes_insert_professor_policy" on remarcacoes_mes for insert with check (is_professor());
create policy "remarcacoes_update_professor_policy" on remarcacoes_mes for update using (is_professor()) with check (is_professor());
create policy "remarcacoes_delete_professor_policy" on remarcacoes_mes for delete using (is_professor());

create policy "pagamentos_select_policy" on pagamentos for select using (
  is_professor() or contrato_id in (
    select c.id
    from contratos c
    where c.aluno_id = (select auth.uid())
  )
);
create policy "pagamentos_insert_professor_policy" on pagamentos for insert with check (is_professor());
create policy "pagamentos_update_professor_policy" on pagamentos for update using (is_professor()) with check (is_professor());
create policy "pagamentos_delete_professor_policy" on pagamentos for delete using (is_professor());

create policy "recessos_select_policy" on recessos for select to authenticated using (true);
create policy "recessos_insert_professor_policy" on recessos for insert with check (is_professor());
create policy "recessos_update_professor_policy" on recessos for update using (is_professor()) with check (is_professor());
create policy "recessos_delete_professor_policy" on recessos for delete using (is_professor());

create policy "flashcards_select_policy" on flashcards for select using (is_professor() or aluno_id = (select auth.uid()));
create policy "flashcards_insert_policy" on flashcards for insert with check (is_professor() or aluno_id = (select auth.uid()));
create policy "flashcards_update_policy" on flashcards for update using (is_professor() or aluno_id = (select auth.uid())) with check (is_professor() or aluno_id = (select auth.uid()));
create policy "flashcards_delete_policy" on flashcards for delete using (is_professor() or aluno_id = (select auth.uid()));

create policy "avaliacoes_select_policy" on avaliacoes_habilidades for select using (is_professor() or aluno_id = (select auth.uid()));
create policy "avaliacoes_insert_professor_policy" on avaliacoes_habilidades for insert with check (is_professor());
create policy "avaliacoes_update_professor_policy" on avaliacoes_habilidades for update using (is_professor()) with check (is_professor());
create policy "avaliacoes_delete_professor_policy" on avaliacoes_habilidades for delete using (is_professor());

create policy "placement_results_select_policy" on placement_results for select using (is_professor() or student_id = (select auth.uid()));
create policy "placement_results_insert_policy" on placement_results for insert with check (is_professor());
create policy "placement_results_update_professor_policy" on placement_results for update using (is_professor()) with check (is_professor());
create policy "placement_results_delete_professor_policy" on placement_results for delete using (is_professor());

create policy "activity_logs_select_policy" on activity_logs for select using (
  is_professor()
  or target_user_id = (select auth.uid())
  or actor_user_id = (select auth.uid())
);

create policy "contract_addenda_select_policy" on contract_addenda for select using (
  is_professor()
  or contract_id in (
    select c.id
    from contratos c
    where c.aluno_id = (select auth.uid())
  )
);
create policy "contract_addenda_insert_professor_policy" on contract_addenda for insert with check (is_professor());
create policy "contract_addenda_update_professor_policy" on contract_addenda for update using (is_professor()) with check (is_professor());
create policy "contract_addenda_delete_professor_policy" on contract_addenda for delete using (is_professor());

create policy "contract_cancellations_select_policy" on contract_cancellations for select using (
  is_professor()
  or student_id = (select auth.uid())
);
create policy "contract_cancellations_insert_professor_policy" on contract_cancellations for insert with check (is_professor());
create policy "contract_cancellations_update_professor_policy" on contract_cancellations for update using (is_professor()) with check (is_professor());
create policy "contract_cancellations_delete_professor_policy" on contract_cancellations for delete using (is_professor());

create policy "payment_cancellation_entries_select_policy" on payment_cancellation_entries for select using (
  is_professor()
  or student_id = (select auth.uid())
);
create policy "payment_cancellation_entries_insert_professor_policy" on payment_cancellation_entries for insert with check (is_professor());
create policy "payment_cancellation_entries_update_professor_policy" on payment_cancellation_entries for update using (is_professor()) with check (is_professor());
create policy "payment_cancellation_entries_delete_professor_policy" on payment_cancellation_entries for delete using (is_professor());

create policy "contract_credit_applications_select_policy" on contract_credit_applications for select using (
  is_professor()
  or student_id = (select auth.uid())
);
create policy "contract_credit_applications_insert_professor_policy" on contract_credit_applications for insert with check (is_professor());
create policy "contract_credit_applications_update_professor_policy" on contract_credit_applications for update using (is_professor()) with check (is_professor());
create policy "contract_credit_applications_delete_professor_policy" on contract_credit_applications for delete using (is_professor());

create policy "document_issuances_select_policy" on document_issuances for select using (
  is_professor()
  or student_id = (select auth.uid())
);
create policy "document_issuances_insert_professor_policy" on document_issuances for insert with check (is_professor());
create policy "document_issuances_update_professor_policy" on document_issuances for update using (is_professor()) with check (is_professor());
create policy "document_issuances_delete_professor_policy" on document_issuances for delete using (is_professor());

-- ============================================================
-- CONTRACT HELPERS
-- ============================================================

create or replace function atualizar_contagem_aulas()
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

drop trigger if exists trigger_atualizar_contagem on aulas;
create trigger trigger_atualizar_contagem
after insert or update on aulas
for each row execute function atualizar_contagem_aulas();

create or replace function concluir_aula_v2(
  p_aula_id integer,
  p_contrato_id integer,
  p_aulas_dadas integer,
  p_aulas_restantes integer,
  p_status_financeiro text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update aulas
  set status = 'dada'
  where id = p_aula_id
    and status <> 'dada';

  if not found then
    return;
  end if;

  update contratos
  set aulas_dadas = p_aulas_dadas,
      aulas_restantes = p_aulas_restantes,
      status_financeiro = p_status_financeiro
  where id = p_contrato_id;
end;
$$;

create or replace function register_student_activity_streak(
  p_student_id uuid,
  p_activity_date date default current_date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_last_activity date;
  v_streak integer;
begin
  select last_activity_date, coalesce(streak_count, 0)
  into v_last_activity, v_streak
  from profiles
  where id = p_student_id
  for update;

  if not found then
    return;
  end if;

  if v_last_activity = p_activity_date then
    return;
  end if;

  if v_last_activity is not null and v_last_activity > p_activity_date then
    return;
  end if;

  update profiles
  set streak_count = case
      when v_last_activity = p_activity_date - interval '1 day' then greatest(v_streak, 1) + 1
      else 1
    end,
    best_streak = greatest(coalesce(best_streak, 0), case
      when v_last_activity = p_activity_date - interval '1 day' then greatest(v_streak, 1) + 1
      else 1
    end),
    last_activity_date = p_activity_date
  where id = p_student_id;
end;
$$;

create or replace function renegotiate_contract_balance(
  p_contract_id integer,
  p_actor_user_id uuid,
  p_new_open_value numeric,
  p_new_installments integer,
  p_first_due_date date,
  p_payment_method text,
  p_notes text default null
)
returns table (
  paid_value numeric,
  previous_open_value numeric,
  new_total_value numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contract contratos%rowtype;
  v_paid_value numeric(10, 2) := 0;
  v_previous_open_value numeric(10, 2) := 0;
  v_paid_installments integer := 0;
  v_open_installments integer := 0;
  v_due_day integer;
  v_installment_value numeric(10, 2);
  v_remainder numeric(10, 2);
  v_due_date date;
  v_index integer;
begin
  if auth.uid() is not null and not is_professor() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;

  if p_new_open_value is null or p_new_open_value < 0 then
    raise exception 'Novo saldo em aberto inválido';
  end if;

  if p_new_installments is null or p_new_installments < 1 then
    raise exception 'Nova quantidade de parcelas inválida';
  end if;

  if p_first_due_date is null then
    raise exception 'Data da primeira parcela é obrigatória';
  end if;

  select *
  into v_contract
  from contratos
  where id = p_contract_id
  for update;

  if not found then
    raise exception 'Contrato não encontrado';
  end if;

  select
    coalesce(sum(case when status = 'pago' then valor else 0 end), 0),
    coalesce(sum(case when status <> 'pago' then valor else 0 end), 0),
    count(*) filter (where status = 'pago'),
    count(*) filter (where status <> 'pago')
  into
    v_paid_value,
    v_previous_open_value,
    v_paid_installments,
    v_open_installments
  from pagamentos
  where contrato_id = p_contract_id;

  if v_paid_installments = 0 then
    raise exception 'Renegociação exige ao menos uma parcela paga';
  end if;

  if v_open_installments = 0 then
    raise exception 'Não há parcelas em aberto para renegociar';
  end if;

  v_due_day := extract(day from p_first_due_date);
  v_installment_value := trunc((p_new_open_value / p_new_installments) * 100) / 100;
  v_remainder := round(p_new_open_value - (v_installment_value * p_new_installments), 2);

  insert into contract_addenda (
    contract_id,
    created_by,
    previous_total_value,
    paid_value,
    previous_open_value,
    new_open_value,
    previous_open_installments,
    new_open_installments,
    previous_payment_method,
    new_payment_method,
    previous_due_day,
    new_due_day,
    first_due_date,
    notes
  ) values (
    p_contract_id,
    p_actor_user_id,
    coalesce(v_contract.valor, 0),
    v_paid_value,
    v_previous_open_value,
    p_new_open_value,
    v_open_installments,
    p_new_installments,
    v_contract.forma_pagamento,
    p_payment_method,
    v_contract.dia_vencimento,
    v_due_day,
    p_first_due_date,
    p_notes
  );

  delete from pagamentos
  where contrato_id = p_contract_id
    and status <> 'pago';

  for v_index in 0..(p_new_installments - 1) loop
    v_due_date := (
      date_trunc('month', p_first_due_date::timestamp)
      + make_interval(months => v_index)
    )::date;
    v_due_date := make_date(
      extract(year from v_due_date)::integer,
      extract(month from v_due_date)::integer,
      least(v_due_day, extract(day from (date_trunc('month', v_due_date::timestamp) + interval '1 month - 1 day'))::integer)
    );

    insert into pagamentos (
      contrato_id,
      parcela_num,
      valor,
      data_vencimento,
      forma,
      status
    ) values (
      p_contract_id,
      v_paid_installments + v_index + 1,
      case
        when v_index = p_new_installments - 1 then round(v_installment_value + v_remainder, 2)
        else v_installment_value
      end,
      v_due_date,
      p_payment_method,
      'pendente'
    );
  end loop;

  update contratos
  set valor = round(v_paid_value + p_new_open_value, 2),
      dia_vencimento = v_due_day,
      forma_pagamento = p_payment_method,
      status_financeiro = 'pendente'
  where id = p_contract_id;

  return query
  select
    v_paid_value,
    v_previous_open_value,
    round(v_paid_value + p_new_open_value, 2);
end;
$$;

create or replace function issue_document_issuance_v1(
  p_contract_id integer,
  p_student_id uuid,
  p_kind text,
  p_title text,
  p_payload jsonb,
  p_content_hash text,
  p_requires_acceptance boolean,
  p_issued_by uuid
)
returns table (
  issuance_id bigint,
  version integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_version integer;
begin
  if p_kind not in ('contract', 'enrollment_declaration', 'cancellation_notice') then
    raise exception 'Tipo de documento inválido';
  end if;

  select coalesce(max(document_issuances.version), 0) + 1
  into v_next_version
  from document_issuances
  where contract_id = p_contract_id
    and kind = p_kind;

  update document_issuances
  set status = 'superseded'
  where contract_id = p_contract_id
    and kind = p_kind
    and status = 'issued';

  insert into document_issuances (
    contract_id,
    student_id,
    kind,
    version,
    title,
    payload,
    content_hash,
    status,
    requires_acceptance,
    issued_by
  ) values (
    p_contract_id,
    p_student_id,
    p_kind,
    v_next_version,
    p_title,
    coalesce(p_payload, '{}'::jsonb),
    coalesce(p_content_hash, ''),
    'issued',
    coalesce(p_requires_acceptance, false),
    p_issued_by
  )
  returning id, document_issuances.version
  into issuance_id, version;

  return next;
end;
$$;

create or replace function cancel_contract_v1(
  p_contract_id integer,
  p_student_id uuid,
  p_cancelled_by uuid,
  p_effective_date date,
  p_status_financeiro text,
  p_reason_code text,
  p_reason_label text,
  p_reason_details text default null,
  p_notes text default null,
  p_lesson_action text default 'auto_cancel_future',
  p_outstanding_action text default 'keep_open_balance',
  p_credit_action text default 'no_credit',
  p_paid_amount numeric default 0,
  p_consumed_value numeric default 0,
  p_outstanding_value numeric default 0,
  p_credit_value numeric default 0,
  p_completed_lessons integer default 0,
  p_future_lesson_ids integer[] default '{}',
  p_payment_snapshots jsonb default '[]'::jsonb,
  p_payment_ids_to_delete integer[] default '{}',
  p_document_title text default null,
  p_document_payload jsonb default '{}'::jsonb,
  p_document_content_hash text default ''
)
returns table (
  cancellation_id bigint,
  issuance_id bigint,
  cancelled_future_lessons integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contract contratos%rowtype;
  v_cancelled_future_lessons integer := 0;
  v_next_version integer;
begin
  if auth.uid() is not null and not is_professor() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;

  select *
  into v_contract
  from contratos
  where id = p_contract_id
  for update;

  if not found then
    raise exception 'Contrato não encontrado';
  end if;

  if v_contract.status = 'cancelado' then
    raise exception 'Este contrato já foi cancelado';
  end if;

  update contratos
  set status = 'cancelado',
      status_financeiro = p_status_financeiro,
      data_fim = p_effective_date
  where id = p_contract_id;

  if p_lesson_action = 'auto_cancel_future' and coalesce(array_length(p_future_lesson_ids, 1), 0) > 0 then
    update aulas
    set status = 'cancelada',
        justificativa_professor = 'Contrato cancelado',
        motivo_remarcacao = format('Contrato cancelado em %s', p_effective_date)
    where contrato_id = p_contract_id
      and id = any(p_future_lesson_ids);

    get diagnostics v_cancelled_future_lessons = row_count;
  end if;

  insert into contract_cancellations (
    contract_id,
    student_id,
    cancelled_by,
    effective_date,
    reason_code,
    reason_label,
    reason_details,
    notes,
    lesson_action,
    outstanding_action,
    credit_action,
    paid_amount,
    consumed_value,
    outstanding_value,
    credit_value,
    completed_lessons,
    future_lessons_cancelled
  ) values (
    p_contract_id,
    p_student_id,
    p_cancelled_by,
    p_effective_date,
    p_reason_code,
    p_reason_label,
    nullif(trim(coalesce(p_reason_details, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    p_lesson_action,
    p_outstanding_action,
    p_credit_action,
    coalesce(p_paid_amount, 0),
    coalesce(p_consumed_value, 0),
    coalesce(p_outstanding_value, 0),
    coalesce(p_credit_value, 0),
    coalesce(p_completed_lessons, 0),
    v_cancelled_future_lessons
  )
  returning id into cancellation_id;

  if p_outstanding_action = 'waive_open_balance' and jsonb_typeof(coalesce(p_payment_snapshots, '[]'::jsonb)) = 'array' then
    insert into payment_cancellation_entries (
      contract_cancellation_id,
      contract_id,
      student_id,
      original_payment_id,
      parcela_num,
      original_status,
      original_amount,
      original_due_date,
      original_payment_method,
      cancellation_reason
    )
    select
      cancellation_id,
      p_contract_id,
      p_student_id,
      entry.original_payment_id,
      entry.parcela_num,
      entry.original_status,
      entry.original_amount,
      entry.original_due_date,
      entry.original_payment_method,
      coalesce(entry.cancellation_reason, 'contract_cancellation')
    from jsonb_to_recordset(coalesce(p_payment_snapshots, '[]'::jsonb)) as entry(
      contract_id integer,
      student_id uuid,
      original_payment_id integer,
      parcela_num integer,
      original_status text,
      original_amount numeric,
      original_due_date date,
      original_payment_method text,
      cancellation_reason text
    );

    if coalesce(array_length(p_payment_ids_to_delete, 1), 0) > 0 then
      delete from pagamentos
      where contrato_id = p_contract_id
        and id = any(p_payment_ids_to_delete)
        and status <> 'pago';
    end if;
  end if;

  select coalesce(max(document_issuances.version), 0) + 1
  into v_next_version
  from document_issuances
  where contract_id = p_contract_id
    and kind = 'cancellation_notice';

  update document_issuances
  set status = 'superseded'
  where contract_id = p_contract_id
    and kind = 'cancellation_notice'
    and status = 'issued';

  insert into document_issuances (
    contract_id,
    student_id,
    kind,
    version,
    title,
    payload,
    content_hash,
    status,
    requires_acceptance,
    issued_by
  ) values (
    p_contract_id,
    p_student_id,
    'cancellation_notice',
    v_next_version,
    coalesce(p_document_title, format('Encerramento contratual #%s', p_contract_id)),
    coalesce(p_document_payload, '{}'::jsonb),
    coalesce(p_document_content_hash, ''),
    'issued',
    false,
    p_cancelled_by
  )
  returning id into issuance_id;

  cancelled_future_lessons := v_cancelled_future_lessons;
  return next;
end;
$$;

create or replace function update_contract_and_pending_payments_v1(
  p_contract_id integer,
  p_plano_id integer,
  p_data_inicio date,
  p_data_fim date,
  p_semestre text,
  p_ano integer,
  p_livro_atual text,
  p_nivel_atual text,
  p_horario text,
  p_valor numeric,
  p_dia_vencimento integer,
  p_forma_pagamento text,
  p_status text,
  p_tipo_contrato text,
  p_dias_da_semana integer[],
  p_desconto_valor numeric,
  p_desconto_percentual numeric,
  p_payment_updates jsonb default '[]'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_contract contratos%rowtype;
  v_payment_update record;
begin
  if auth.uid() is not null and not is_professor() then
    raise exception 'Acesso negado' using errcode = '42501';
  end if;

  select *
  into v_contract
  from contratos
  where id = p_contract_id
  for update;

  if not found then
    raise exception 'Contrato não encontrado';
  end if;

  update contratos
  set plano_id = p_plano_id,
      data_inicio = p_data_inicio,
      data_fim = p_data_fim,
      semestre = p_semestre,
      ano = p_ano,
      livro_atual = p_livro_atual,
      nivel_atual = p_nivel_atual,
      horario = p_horario,
      valor = p_valor,
      dia_vencimento = p_dia_vencimento,
      forma_pagamento = p_forma_pagamento,
      status = p_status,
      tipo_contrato = p_tipo_contrato,
      dias_da_semana = p_dias_da_semana,
      desconto_valor = coalesce(p_desconto_valor, 0),
      desconto_percentual = coalesce(p_desconto_percentual, 0)
  where id = p_contract_id;

  for v_payment_update in
    select *
    from jsonb_to_recordset(coalesce(p_payment_updates, '[]'::jsonb)) as entry(
      id integer,
      valor numeric,
      forma text,
      data_vencimento date
    )
  loop
    update pagamentos
    set valor = v_payment_update.valor,
        forma = v_payment_update.forma,
        data_vencimento = v_payment_update.data_vencimento
    where id = v_payment_update.id
      and contrato_id = p_contract_id
      and status <> 'pago';

    if not found then
      raise exception 'Pagamento pendente não encontrado para atualização: %', v_payment_update.id;
    end if;
  end loop;
end;
$$;



-- ============================================================
-- Reconciliacao com o banco de producao (2026-05-31)
-- Objetos que existiam em producao mas faltavam neste snapshot.
-- Capturados via pg_get_functiondef / information_schema.triggers.
-- ============================================================

-- Cria automaticamente a linha em profiles quando um usuario nasce em auth.users.
-- (A funcao estava ausente do snapshot; e ela que torna desnecessario o INSERT
--  manual de profile no signup.)
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email), new.email, 'aluno');
  return new;
end;
$$;

-- NOTA: a trigger fica em auth.users (schema auth). O nome abaixo segue a convencao
-- padrao do Supabase ('on_auth_user_created'); confirmar com pg_get_triggerdef se difere.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function handle_new_user();

-- Trava de seguranca: impede que um nao-professor altere a propria coluna `role`
-- (escalonamento de privilegio). Aplicada via migracao 20260531_lock_profile_role.sql.
create or replace function prevent_role_self_escalation()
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

drop trigger if exists trg_lock_profile_role on profiles;
create trigger trg_lock_profile_role
before update on profiles
for each row execute function prevent_role_self_escalation();

-- AI-estimated per-skill scores per lesson (complements the monthly manual eval).
create table if not exists aula_skill_scores (
  id uuid primary key default gen_random_uuid(),
  aula_id integer not null references aulas(id) on delete cascade,
  aluno_id uuid not null references profiles(id) on delete cascade,
  speaking integer check (speaking between 1 and 10),
  listening integer check (listening between 1 and 10),
  reading integer check (reading between 1 and 10),
  writing integer check (writing between 1 and 10),
  created_at timestamptz not null default now(),
  unique (aula_id)
);

create index if not exists idx_aula_skill_scores_aluno_id on aula_skill_scores (aluno_id);

alter table aula_skill_scores enable row level security;

create policy "aula_skill_scores_select_policy" on aula_skill_scores
  for select using (is_professor() or aluno_id = (select auth.uid()));
create policy "aula_skill_scores_insert_professor_policy" on aula_skill_scores
  for insert with check (is_professor());
create policy "aula_skill_scores_update_professor_policy" on aula_skill_scores
  for update using (is_professor()) with check (is_professor());
create policy "aula_skill_scores_delete_professor_policy" on aula_skill_scores
  for delete using (is_professor());

-- ============================================================
-- Schema drift reconciliation (tables defined only in migrations)
-- Self-contained idempotent blocks so a fresh bootstrap from this
-- file matches production. Sourced from:
--   20260601_pricing_settings.sql, 20260602_pricing_tiers.sql,
--   20260610_placement_invites.sql
-- ============================================================

-- PRICING (singleton settings + adjustment audit log) ---------
create table if not exists pricing_settings (
  id boolean primary key default true,
  price_semestral_1x numeric(10,2) not null default 1920,
  price_semestral_2x numeric(10,2) not null default 2880,
  price_avulsa numeric(10,2) not null default 90,
  tier_pricing jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  constraint pricing_settings_singleton check (id = true)
);

insert into pricing_settings (id) values (true) on conflict (id) do nothing;

create table if not exists pricing_adjustments (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('ipca', 'manual')),
  percent numeric(6,3),
  prices_before jsonb not null,
  prices_after jsonb not null,
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- Snapshot of the standard price + deviation justification on a contract.
alter table contratos
  add column if not exists valor_padrao numeric(10,2),
  add column if not exists pricing_override_reason text;

alter table pricing_settings enable row level security;
alter table pricing_adjustments enable row level security;

drop policy if exists "pricing_settings_select_professor" on pricing_settings;
drop policy if exists "pricing_settings_update_professor" on pricing_settings;
drop policy if exists "pricing_settings_insert_professor" on pricing_settings;
create policy "pricing_settings_select_professor" on pricing_settings for select using (is_professor());
create policy "pricing_settings_update_professor" on pricing_settings for update using (is_professor()) with check (is_professor());
create policy "pricing_settings_insert_professor" on pricing_settings for insert with check (is_professor());

drop policy if exists "pricing_adjustments_select_professor" on pricing_adjustments;
drop policy if exists "pricing_adjustments_insert_professor" on pricing_adjustments;
create policy "pricing_adjustments_select_professor" on pricing_adjustments for select using (is_professor());
create policy "pricing_adjustments_insert_professor" on pricing_adjustments for insert with check (is_professor());

-- PLACEMENT INVITES (professor-issued, optional validity window) ----
create table if not exists placement_invites (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references profiles(id) on delete cascade,
  created_by uuid references profiles(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'used', 'revoked')),
  valid_from timestamptz,
  valid_until timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint placement_invites_window_check check (
    valid_from is null or valid_until is null or valid_from <= valid_until
  )
);

create index if not exists idx_placement_invites_student_status
  on placement_invites (student_id, status);

alter table placement_invites enable row level security;

drop policy if exists "placement_invites_select_policy" on placement_invites;
drop policy if exists "placement_invites_insert_professor_policy" on placement_invites;
drop policy if exists "placement_invites_update_policy" on placement_invites;
drop policy if exists "placement_invites_delete_professor_policy" on placement_invites;
create policy "placement_invites_select_policy" on placement_invites
  for select using (is_professor() or student_id = (select auth.uid()));
create policy "placement_invites_insert_professor_policy" on placement_invites
  for insert with check (is_professor());
create policy "placement_invites_update_policy" on placement_invites
  for update
  using (is_professor() or student_id = (select auth.uid()))
  with check (is_professor() or (student_id = (select auth.uid()) and status = 'used'));
create policy "placement_invites_delete_professor_policy" on placement_invites
  for delete using (is_professor());

-- ============================================================
-- EXECUTE lock-down for SECURITY DEFINER RPCs.
-- Mirrors migrations/20261213120000_lock_rpc_execute.sql (see it for rationale).
-- ============================================================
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

-- ===========================================================================
-- Phase 2 (migration 20261213140000): indexes, constraints, homework storage.
-- ===========================================================================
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

-- ===========================================================================
-- Phase 3 (migration 20261213150000): single-use grading of placement modules.
-- ===========================================================================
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

-- ---------------------------------------------------------------------------
-- Teacher-only lesson text (migration 20261216120000)
-- ---------------------------------------------------------------------------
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
