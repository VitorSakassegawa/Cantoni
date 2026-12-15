import PageHeader from '@/components/dashboard/PageHeader'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react'
import { formatDateOnly } from '@/lib/utils'

export const dynamic = 'force-dynamic'

type AtribuicaoListRow = {
  id: string
  status: 'pendente' | 'entregue' | 'corrigida'
  due_date: string | null
  nota: number | null
  acertos: number | null
  total_objetivas: number | null
  assigned_at: string
  atividades: { titulo: string; nivel: string | null } | null
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  pendente: { label: 'Para fazer', cls: 'bg-amber-50 text-amber-700 border-amber-100' },
  entregue: { label: 'Aguardando correção', cls: 'bg-blue-50 text-blue-700 border-blue-100' },
  corrigida: { label: 'Corrigida', cls: 'bg-emerald-50 text-emerald-700 border-emerald-100' },
}

export default async function AlunoAtividadesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Service-role read, strictly scoped to this student: the `atividades` table
  // is professor-only under RLS (it holds answer keys), so an RLS-bound join
  // would return null and hide every assignment. We only select safe columns
  // (titulo/nivel) — never `questoes`.
  const serviceSupabase = await createServiceClient()
  const { data } = await serviceSupabase
    .from('atividade_atribuicoes')
    .select('id, status, due_date, nota, acertos, total_objetivas, assigned_at, atividades(titulo, nivel)')
    .eq('aluno_id', user.id)
    .order('assigned_at', { ascending: false })

  const atribuicoes = ((data as unknown as AtribuicaoListRow[]) || []).filter((a) => a.atividades)
  const pendentes = atribuicoes.filter((a) => a.status === 'pendente')

  return (
    <div className="mx-auto max-w-4xl animate-fade-in space-y-8 pb-16">
      <PageHeader
        title="Atividades"
        description={
          pendentes.length > 0
            ? `${pendentes.length} atividade${pendentes.length === 1 ? '' : 's'} para fazer`
            : 'Tudo em dia. Novas atividades aparecem aqui quando o professor enviar.'
        }
      />

      {atribuicoes.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-slate-900">Nenhuma atividade ainda</h2>
          <p className="mt-1 text-sm text-slate-600">Quando o professor enviar um exercício, ele aparece aqui.</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {atribuicoes.map((atr) => {
            const meta = STATUS_META[atr.status] || STATUS_META.pendente
            return (
              <Link
                key={atr.id}
                href={`/aluno/atividades/${atr.id}`}
                className="group flex items-center justify-between gap-4 px-4 py-4 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 sm:px-6"
              >
                <div className="min-w-0 space-y-2">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {atr.atividades?.titulo}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className={`border text-xs font-medium ${meta.cls}`}>
                      {meta.label}
                    </Badge>
                    {atr.atividades?.nivel ? (
                      <Badge variant="outline" className="text-xs font-medium text-slate-500">
                        {atr.atividades.nivel}
                      </Badge>
                    ) : null}
                    {atr.due_date && atr.status === 'pendente' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                        <Clock className="h-3 w-3" /> até {formatDateOnly(atr.due_date)}
                      </span>
                    ) : null}
                    {atr.status !== 'pendente' && atr.total_objetivas ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                        <CheckCircle2 className="h-3 w-3" /> {atr.acertos}/{atr.total_objetivas}
                        {atr.nota !== null ? ` • nota ${Number(atr.nota).toFixed(1)}` : ''}
                      </span>
                    ) : null}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:text-blue-500" />
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
