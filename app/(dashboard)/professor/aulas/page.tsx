import { createClient } from '@/lib/supabase/server'
export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { BookOpen, ChevronLeft, Search, Filter } from 'lucide-react'
import Link from 'next/link'
import AulasTimeline from '@/components/dashboard/AulasTimeline'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import ManualTranscriptImportButton from '@/components/dashboard/ManualTranscriptImportButton'
import { createServiceClient } from '@/lib/supabase/server'
import { hydrateHomeworkAttachmentUrls } from '@/lib/homework-storage'
import type { TimelineAula } from '@/lib/dashboard-types'

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

function defaultWindowStart() {
  return new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
}

export default async function ProfessorAulasPage({ searchParams }: PageProps) {
  const resolvedParams = await searchParams
  const supabase = await createClient()
  const serviceSupabase = await createServiceClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'professor') redirect('/aluno')

  const search = typeof resolvedParams.search === 'string' ? resolvedParams.search : ''
  const status = typeof resolvedParams.status === 'string' ? resolvedParams.status : ''
  // By default the list starts 60 days back: older lessons only make the page
  // heavier (each row signs its attachments). The full history is one click away.
  const showAll = resolvedParams.periodo === 'todas'
  const windowStart = defaultWindowStart()

  // Fetch classes for the professor's active contracts
  let query = supabase
    .from('aulas')
    .select('*, contratos!inner(status, aluno_id, tipo_contrato, profiles!inner(full_name))')
    .eq('contratos.status', 'ativo')
    .order('data_hora', { ascending: true })

  if (search) {
    query = query.ilike('contratos.profiles.full_name', `%${search}%`)
  }

  if (status) {
    query = query.eq('status', status)
  }

  if (!showAll) {
    // Lessons still open (never marked as given or cancelled) stay visible
    // however old they are: they are exactly the ones waiting for the teacher.
    query = query.or(`data_hora.gte.${windowStart},status.in.(agendada,confirmada)`)
  }

  const { data: aulas } = await query
  const aulasComAnexosAssinados = await hydrateHomeworkAttachmentUrls(
    serviceSupabase,
    (aulas as TimelineAula[] | null | undefined) || []
  )

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-20 animate-fade-in">
      <Link href="/professor" className="flex min-h-6 items-center gap-2 text-slate-400 hover:text-blue-600 transition-colors font-black text-xs uppercase tracking-widest group">
        <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
        Voltar para o início
      </Link>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="space-y-4">
          <h1 className="text-4xl font-black text-slate-900 tracking-tighter">Gestão de Aulas</h1>
          <p className="text-slate-500 font-medium">Histórico completo, controle de conteúdos e gestão de status.</p>
        </div>

        <form className="flex flex-wrap items-center gap-3 bg-white p-3 rounded-2xl shadow-sm border border-slate-100">
          <div className="relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
            <Input 
              name="search" 
              aria-label="Buscar aluno"
              defaultValue={search} 
              placeholder="Buscar aluno..." 
              className="h-10 pl-10 w-64 rounded-xl border-slate-50 bg-slate-50 focus:bg-white transition-all text-xs font-bold" 
            />
          </div>
          
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <select 
              name="status"
              aria-label="Status da aula" 
              defaultValue={status}
              className="h-10 w-full sm:w-auto px-4 rounded-xl border-slate-50 bg-slate-50 text-xs font-black uppercase tracking-widest text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all cursor-pointer"
            >
              <option value="">Todos os Status</option>
              <option value="agendada">Agendadas</option>
              <option value="confirmada">Confirmadas</option>
              <option value="dada">Dadas</option>
              <option value="cancelada">Canceladas</option>
            </select>

            <select
              name="periodo"
              aria-label="Período"
              defaultValue={showAll ? 'todas' : ''}
              className="h-10 w-full sm:w-auto px-4 rounded-xl border-slate-50 bg-slate-50 text-xs font-black uppercase tracking-widest text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all cursor-pointer"
            >
              <option value="">Recentes e em aberto</option>
              <option value="todas">Todo o histórico</option>
            </select>
            
            <Button type="submit" className="h-10 px-6 rounded-xl lms-gradient text-white flex items-center gap-2 shadow-lg shadow-blue-500/20 hover:scale-105 active:scale-95 transition-all">
              <Filter className="w-3.5 h-3.5" />
              Filtrar
            </Button>
          </div>
        </form>
      </div>

      <Card className="glass-card border-none overflow-hidden">
        <CardHeader className="p-8 bg-slate-50/50 border-b border-slate-100/50">
          <CardTitle className="text-xs font-black text-blue-600 uppercase tracking-[0.2em] flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            Timeline Cronológica
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="border-b border-slate-100 px-6 py-6">
            <ManualTranscriptImportButton />
          </div>
          <AulasTimeline aulas={aulasComAnexosAssinados || []} isProfessor={true} />
        </CardContent>
      </Card>
      
      {(!aulasComAnexosAssinados || aulasComAnexosAssinados.length === 0) && (
        <div className="text-center py-20">
          <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Search className="w-8 h-8 text-slate-300" />
          </div>
          <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">Nenhuma aula encontrada para esses filtros</p>
          {search || status ? (
            <Link href="/professor/aulas" className="mt-4 inline-block text-xs font-black text-blue-600 uppercase tracking-tighter hover:underline">
              Limpar Filtros
            </Link>
          ) : null}
        </div>
      )}
    </div>
  )
}
