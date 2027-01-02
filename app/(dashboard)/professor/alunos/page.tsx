import { getSession } from '@/lib/supabase/session'
export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import type { Route } from 'next'
import Link from 'next/link'
import PageHeader from '@/components/dashboard/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Initials } from '@/components/ui/initials'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { Search } from 'lucide-react'
import { withEffectivePaymentStatus } from '@/lib/payments'
import { formatLevel } from '@/lib/utils'
import type { ProfessorContractSummary, StudentListProfile } from '@/lib/dashboard-types'

const PAGE_SIZE = 24

export default async function AlunosPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { supabase, user } = await getSession()
  if (!user) redirect('/login')

  const { q, page: pageParam } = await searchParams
  const requestedPage = Math.max(1, Number.parseInt(pageParam || '1', 10) || 1)
  const query = (q || '').trim()
  // sanitiza para o parser de .or() do PostgREST (vírgula e parênteses são separadores)
  const safeQuery = query.replace(/[,()]/g, ' ').trim()

  let alunosQuery = supabase
    .from('profiles')
    // Only what the list shows; '*' also pulled the encrypted CPF of every student.
    .select('id, full_name, email, phone, birth_date', { count: 'exact' })
    .eq('role', 'aluno')
    .order('full_name')
    .range((requestedPage - 1) * PAGE_SIZE, requestedPage * PAGE_SIZE - 1)
  if (safeQuery) {
    alunosQuery = alunosQuery.or(`full_name.ilike.%${safeQuery}%,email.ilike.%${safeQuery}%`)
  }
  // The two reads do not depend on each other: run them together.
  const [{ data: alunos, count: totalAlunos }, { data: contratos }] = await Promise.all([
    alunosQuery,
    supabase.from('contratos').select('*, planos(freq_semana), pagamentos(status, data_vencimento, data_pagamento, mercadopago_status)').eq('status', 'ativo'),
  ])
  const studentList = (alunos as StudentListProfile[] | null | undefined) || []
  const activeContracts = (contratos as ProfessorContractSummary[] | null | undefined) || []
  const total = totalAlunos ?? studentList.length
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  // A page past the end (stale link, list shrank) goes back to the last one.
  if (requestedPage > pageCount) {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (pageCount > 1) params.set('page', String(pageCount))
    const qs = params.toString()
    redirect(qs ? `/professor/alunos?${qs}` : '/professor/alunos')
  }
  const hrefForPage = (target: number) => {
    const params = new URLSearchParams()
    if (query) params.set('q', query)
    if (target > 1) params.set('page', String(target))
    const qs = params.toString()
    return (qs ? `/professor/alunos?${qs}` : '/professor/alunos') as Route
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Alunos"
        description={
          query
            ? `${total} resultado${total === 1 ? '' : 's'} para “${query}”`
            : `${total} aluno${total === 1 ? '' : 's'} na plataforma`
        }
      >
        <Button asChild>
          <Link href="/professor/alunos/novo">Matricular aluno</Link>
        </Button>
      </PageHeader>

      <form method="GET" role="search" className="flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <Input
            name="q"
            type="text"
            defaultValue={query}
            placeholder="Nome ou e-mail"
            aria-label="Buscar alunos por nome ou e-mail"
            className="pl-9"
          />
        </div>
        <Button type="submit" variant="outline">
          Buscar
        </Button>
        {query ? (
          <Button asChild variant="ghost">
            <Link href="/professor/alunos">Limpar</Link>
          </Button>
        ) : null}
      </form>

      {studentList.length === 0 ? (
        <div className="surface px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            {query ? `Nenhum aluno encontrado para “${query}”` : 'Nenhum aluno cadastrado'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {query ? 'Tente outro nome ou e-mail, ou limpe a busca.' : 'Matricule o primeiro aluno para começar.'}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden surface">
          <table className="w-full text-left text-sm">
            <thead className="hidden border-b border-slate-200 text-slate-500 md:table-header-group">
              <tr>
                <th scope="col" className="w-[38%] px-6 py-3 font-normal">Aluno</th>
                <th scope="col" className="px-4 py-3 font-normal">Nível</th>
                <th scope="col" className="hidden px-4 py-3 font-normal lg:table-cell">Material</th>
                <th scope="col" className="px-4 py-3 font-normal">Aulas restantes</th>
                <th scope="col" className="px-6 py-3 font-normal">Pagamento</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {studentList.map((aluno) => {
                const contrato = activeContracts.find((item) => item.aluno_id === aluno.id)
                const overdue = contrato?.pagamentos?.some(
                  (payment) => withEffectivePaymentStatus(payment).effectiveStatus === 'atrasado'
                )
                const payment = !contrato
                  ? { label: 'Sem contrato', variant: 'secondary' as const }
                  : overdue
                    ? { label: 'Atrasado', variant: 'destructive' as const }
                    : contrato.status_financeiro === 'pendente'
                      ? { label: 'Pendente', variant: 'warning' as const }
                      : { label: 'Em dia', variant: 'success' as const }

                return (
                  <tr key={aluno.id} className="relative transition-colors hover:bg-slate-50">
                    <td className="max-w-0 px-4 py-4 md:px-6">
                      <div className="flex items-center gap-3">
                        <Initials name={aluno.full_name} className="max-sm:hidden" />
                        <div className="min-w-0">
                          <Link
                            href={`/professor/alunos/${aluno.id}`}
                            className="block truncate font-medium text-slate-900 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-blue-500"
                          >
                            {aluno.full_name}
                          </Link>
                          <span className="block truncate text-slate-500">
                            {aluno.email}
                            {aluno.phone ? `, ${aluno.phone}` : ''}
                          </span>
                          {contrato ? (
                            <span className="block text-slate-500 md:hidden">
                              {contrato.nivel_atual ? `${formatLevel(contrato.nivel_atual)}, ` : ''}
                              {contrato.aulas_restantes} de {contrato.aulas_totais} aulas restantes
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </td>
                    <td className="hidden px-4 py-4 text-slate-700 md:table-cell">{formatLevel(contrato?.nivel_atual) || '–'}</td>
                    <td className="hidden px-4 py-4 text-slate-700 lg:table-cell">{contrato?.livro_atual || '–'}</td>
                    <td className="hidden whitespace-nowrap px-4 py-4 tabular-nums text-slate-700 md:table-cell">
                      {contrato ? `${contrato.aulas_restantes} de ${contrato.aulas_totais}` : '–'}
                      {contrato?.planos?.freq_semana ? (
                        <span className="text-slate-500">, {contrato.planos.freq_semana}x por semana</span>
                      ) : null}
                    </td>
                    <td className="w-px whitespace-nowrap px-4 py-4 text-right md:px-6 md:text-left">
                      <Badge variant={payment.variant}>{payment.label}</Badge>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Pagination page={requestedPage} pageCount={pageCount} hrefFor={hrefForPage} label="Páginas de alunos" />
    </div>
  )
}
