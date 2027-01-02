import { getSession } from '@/lib/supabase/session'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import ContratoForm from '@/components/dashboard/ContratoForm'
import Breadcrumbs from '@/components/dashboard/Breadcrumbs'
import ContractUnavailable from '@/components/dashboard/ContractUnavailable'

export default async function ProfessorEditContratoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { id: aluno_id } = await params
  const resolvedSearchParams = await searchParams
  const contratoId = Array.isArray(resolvedSearchParams.id)
    ? resolvedSearchParams.id[0]
    : resolvedSearchParams.id

  const { supabase, user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')

  const { data: alunoRow } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', aluno_id)
    .single()
  const alunoNome = alunoRow?.full_name || 'Aluno'

  let query = supabase.from('contratos').select('*').eq('aluno_id', aluno_id)

  if (contratoId) {
    query = query.eq('id', contratoId)
  } else {
    query = query.eq('status', 'ativo')
  }

  const { data: contrato, error } = await query.maybeSingle()

  if (error || !contrato) {
    return (
      <ContractUnavailable
        alunoId={aluno_id}
        title="Edição Acadêmica"
        message="Nenhum contrato ativo encontrado para este aluno."
      />
    )
  }

  const { count: paidPaymentsCount } = await supabase
    .from('pagamentos')
    .select('id', { count: 'exact', head: true })
    .eq('contrato_id', contrato.id)
    .eq('status', 'pago')

  const { count: openPaymentsCount } = await supabase
    .from('pagamentos')
    .select('id', { count: 'exact', head: true })
    .eq('contrato_id', contrato.id)
    .neq('status', 'pago')

  const contractWithFlags = {
    ...contrato,
    has_paid_payments: (paidPaymentsCount || 0) > 0,
  }

  return (
    <div className="max-w-4xl mx-auto space-y-10 pb-20 animate-fade-in">
      <div className="flex flex-col gap-6">
        <Breadcrumbs
          items={[
            { label: 'Alunos', href: '/professor/alunos' },
            { label: alunoNome, href: `/professor/alunos/${aluno_id}` },
            { label: 'Editar contrato' },
          ]}
        />
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">Edição Acadêmica</h1>
          <p className="text-slate-500 italic">Sincronização automática de pagamentos habilitada.</p>
        </div>
        {contractWithFlags.has_paid_payments && (openPaymentsCount || 0) > 0 && (
          <div className="rounded-xl border border-amber-100 bg-amber-50 p-6">
            <p className="text-xs font-medium text-amber-700">Fluxo recomendado</p>
            <p className="mt-2 text-sm text-amber-800">
              Este contrato já tem parcelas pagas. Para mudar valor, vencimento ou forma de pagamento do saldo restante, use o aditivo de renegociação.
            </p>
            <Link
              href={`/professor/alunos/${aluno_id}/contrato/renegociar?id=${contrato.id}`}
              className="mt-4 inline-flex h-11 items-center justify-center rounded-lg bg-amber-700 px-5 text-sm font-medium text-white transition-colors hover:bg-amber-800"
            >
              Abrir renegociação
            </Link>
          </div>
        )}
      </div>

      <ContratoForm alunoId={aluno_id} initialData={contractWithFlags} />
    </div>
  )
}
