import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { resolveCpf } from '@/lib/cpf-security'
import { todayInSaoPaulo } from '@/lib/dates'
import { stripTeacherOnlySections } from '@/lib/lesson-summary-filter'

export const dynamic = 'force-dynamic'

/**
 * Data portability (LGPD art. 18, V): the signed-in user downloads a copy of
 * their own data. Queries run with the user's own session, so row-level security
 * guarantees nothing belonging to anyone else can be included. The exception is
 * the lessons: their summaries are only readable by the server, so that query uses
 * the service role, limited to the contracts found with the user's session.
 */
export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select(
      'id, role, full_name, email, phone, cpf, cpf_encrypted, cpf_last4, birth_date, data_inscricao, nivel, tipo_aula, cefr_level, streak_count, best_streak, last_activity_date, placement_test_completed, created_at'
    )
    .eq('id', user.id)
    .maybeSingle()

  const { data: contratos } = await supabase
    .from('contratos')
    .select(
      'id, plano_id, data_inicio, data_fim, semestre, ano, aulas_totais, aulas_dadas, aulas_restantes, status, status_financeiro, livro_atual, nivel_atual, horario, valor, dia_vencimento, forma_pagamento, tipo_contrato, dias_da_semana, created_at'
    )
    .eq('aluno_id', user.id)

  const contratoIds = (contratos || []).map((contrato) => contrato.id)
  const serviceSupabase = await createServiceClient()
  const noContracts = contratoIds.length === 0

  const [aulas, pagamentos, flashcards, nivelamentos, documentos, avaliacoes, remarcacoes] = await Promise.all([
    noContracts
      ? { data: [] }
      : serviceSupabase
          .from('aulas')
          .select(
            'id, contrato_id, data_hora, duracao_minutos, status, ai_summary_pt, ai_summary_en, homework, homework_completed, homework_due_date'
          )
          .in('contrato_id', contratoIds)
          .order('data_hora'),
    noContracts
      ? { data: [] }
      : supabase
          .from('pagamentos')
          .select('id, contrato_id, parcela_num, valor, data_vencimento, data_pagamento, forma, status')
          .in('contrato_id', contratoIds)
          .order('data_vencimento'),
    supabase.from('flashcards').select('*').eq('aluno_id', user.id),
    supabase
      .from('placement_results')
      .select('id, cefr_level, score, total_questions, insights, created_at')
      .eq('student_id', user.id),
    supabase
      .from('document_issuances')
      .select('id, contract_id, kind, version, status, created_at, accepted_at, accepted_name, content_hash')
      .eq('student_id', user.id),
    supabase.from('avaliacoes_habilidades').select('*').eq('aluno_id', user.id),
    supabase.from('remarcacoes_mes').select('mes, quantidade').eq('aluno_id', user.id),
  ])

  let cpf: string | null = null
  try {
    cpf = resolveCpf(profile)
  } catch {
    cpf = profile?.cpf_last4 ? `***.***.***-${String(profile.cpf_last4).slice(-2)}` : null
  }

  const { cpf_encrypted: _encrypted, cpf_last4: _last4, ...profileRest } = profile || {
    cpf_encrypted: null,
    cpf_last4: null,
  }
  void _encrypted
  void _last4

  const body = {
    geradoEm: new Date().toISOString(),
    titular: { ...profileRest, cpf },
    contratos: contratos || [],
    // Same view the student has in the portal: teacher-only sections removed.
    aulas: ((aulas.data || []) as Array<Record<string, unknown>>).map((aula) => ({
      ...aula,
      ai_summary_pt: typeof aula.ai_summary_pt === 'string' ? stripTeacherOnlySections(aula.ai_summary_pt) : null,
      ai_summary_en: typeof aula.ai_summary_en === 'string' ? stripTeacherOnlySections(aula.ai_summary_en) : null,
    })),
    pagamentos: pagamentos.data || [],
    flashcards: flashcards.data || [],
    testesDeNivel: nivelamentos.data || [],
    documentos: documentos.data || [],
    avaliacoes: avaliacoes.data || [],
    remarcacoes: remarcacoes.data || [],
  }

  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="meus-dados-cantoni-${todayInSaoPaulo()}.json"`,
      'Cache-Control': 'no-store',
    },
  })
}
