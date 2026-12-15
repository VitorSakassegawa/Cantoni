import PageHeader from '@/components/dashboard/PageHeader'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import ManualCronCard from '@/components/dashboard/ManualCronCard'

export default async function ProfessorCronPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'professor') {
    redirect('/aluno')
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Rotinas" description="Tarefas que você pode rodar quando precisar" />

      <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
        No plano atual da Vercel, só uma rotina por dia roda sozinha, sem horário exato. Por isso, apenas a marcação de
        pagamentos atrasados é automática; lembretes e transcrições dependem de você.
      </p>

      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        <ManualCronCard
          label="Financeiro"
          title="Marcar pagamentos atrasados"
          description="Varre as parcelas pendentes com vencimento anterior a hoje e atualiza o status local para atrasado. Esta é a única rotina mantida em cron automático na Vercel, mas o professor também pode executá-la manualmente para forçar a atualização imediata do painel financeiro."
          details={[
            'Uso recomendado: no início do dia ou após ajustar pagamentos manualmente.',
            'Efeito esperado: contratos e indicadores financeiros refletem o atraso no painel.',
            'Permanece automático: 1x por dia na Vercel Hobby.',
          ]}
          endpoint="/api/professor/cron/marcar-atrasados"
          badge="Automático + manual"
        />

        <ManualCronCard
          label="Lembretes"
          title="Enviar lembretes de aula"
          description="Na execução manual, procura aulas agendadas nas próximas 24 horas e envia os lembretes pendentes por e-mail. Essa rotina saiu do cron automático para respeitar a limitação do plano Hobby da Vercel."
          details={[
            'Uso recomendado: quando quiser disparar os lembretes das próximas 24 horas, inclusive aulas de hoje mais tarde.',
            'Efeito esperado: envia e marca reminder_sent para não repetir indevidamente.',
            'A rota automática continua reservada para janelas mais controladas do dia seguinte.',
          ]}
          endpoint="/api/professor/cron/lembretes-aula"
          badge="Manual"
        />

        <ManualCronCard
          label="Assinatura"
          title="Lembrar contratos pendentes de assinatura"
          description="Procura contratos emitidos que ainda não foram assinados/aceitos pelo aluno e envia um e-mail de lembrete com link direto para a assinatura digital. Útil quando o aluno demora a entrar no portal."
          details={[
            'Uso recomendado: alguns dias após emitir o contrato, se o aluno ainda não assinou.',
            'Efeito esperado: envia o lembrete por e-mail e registra no histórico do aluno.',
            'Proteção contra spam: respeita intervalo mínimo entre lembretes e um teto de 3 por contrato.',
          ]}
          endpoint="/api/professor/cron/lembretes-assinatura"
          badge="Manual"
        />

        <ManualCronCard
          label="Google Meet"
          title="Importar transcripts e gerar resumo"
          description="Busca transcrições elegíveis do Google Meet, importa o conteúdo para a aula e atualiza resumo, homework e flashcards quando houver material disponível. O processamento continua respeitando a janela mínima de 30 minutos após a aula."
          details={[
            'Uso recomendado: após concluir aulas e aguardar a transcript aparecer no Google Meet.',
            'Efeito esperado: preenche class_notes, resumo da IA, homework e vocabulário.',
            'Limitação Vercel Hobby: execuções a cada 30 minutos não podem ficar automáticas.',
          ]}
          endpoint="/api/professor/aulas/importar-transcricoes"
          actionLabel="Importar agora"
          badge="Manual"
          resultKind="transcript"
        />
      </div>
    </div>
  )
}
