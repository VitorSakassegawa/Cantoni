import PageHeader from '@/components/dashboard/PageHeader'
import { getSession } from '@/lib/supabase/session'
export const dynamic = 'force-dynamic'
import { redirect } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Search } from 'lucide-react'
import Link from 'next/link'
import AulasTimeline from '@/components/dashboard/AulasTimeline'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import ManualTranscriptImportButton from '@/components/dashboard/ManualTranscriptImportButton'
import { createServiceClient } from '@/lib/supabase/server'
import { hydrateHomeworkAttachmentUrls } from '@/lib/homework-storage'
import { toLessonListItem } from '@/lib/lesson-list'
import type { TimelineAula } from '@/lib/dashboard-types'

interface PageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

function defaultWindowStart() {
  return new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString()
}

export default async function ProfessorAulasPage({ searchParams }: PageProps) {
  const resolvedParams = await searchParams
  const { supabase, user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')
  // Lesson notes and summaries are only readable by the server (role checked above).
  const serviceSupabase = await createServiceClient()

  const search = typeof resolvedParams.search === 'string' ? resolvedParams.search : ''
  const status = typeof resolvedParams.status === 'string' ? resolvedParams.status : ''
  // By default the list starts 60 days back: older lessons only make the page
  // heavier (each row signs its attachments). The full history is one click away.
  const showAll = resolvedParams.periodo === 'todas'
  const windowStart = defaultWindowStart()

  // Fetch classes for the professor's active contracts
  let query = serviceSupabase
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
    ((aulas as TimelineAula[] | null | undefined) || []).map(toLessonListItem)
  )

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-20 animate-fade-in">
      <div className="space-y-6">
        <PageHeader title="Aulas" description="Agenda, conteúdos e presença de todos os alunos" />

        <form className="flex flex-wrap items-center gap-2">
          <div className="relative group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-blue-600 transition-colors" />
            <Input 
              name="search" 
              aria-label="Buscar aluno"
              defaultValue={search} 
              placeholder="Buscar aluno..." 
              className="pl-10 sm:w-64" 
            />
          </div>
          
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <select 
              name="status"
              aria-label="Status da aula" 
              defaultValue={status}
              className="h-10 w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:w-auto"
            >
              <option value="">Todos os status</option>
              <option value="agendada">Agendadas</option>
              <option value="confirmada">Confirmadas</option>
              <option value="dada">Dadas</option>
              <option value="cancelada">Canceladas</option>
            </select>

            <select
              name="periodo"
              aria-label="Período"
              defaultValue={showAll ? 'todas' : ''}
              className="h-10 w-full cursor-pointer rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 sm:w-auto"
            >
              <option value="">Recentes e em aberto</option>
              <option value="todas">Todo o histórico</option>
            </select>
            
            <Button type="submit" variant="outline">
              Filtrar
            </Button>
          </div>
        </form>
      </div>

      <Card className="glass-card overflow-hidden">
        <CardContent className="p-0">
          <div className="border-b border-slate-100 px-6 py-6">
            <ManualTranscriptImportButton />
          </div>
          <AulasTimeline
            aulas={aulasComAnexosAssinados || []}
            isProfessor={true}
            defaultFilter={resolvedParams.grupo === 'aguardando' ? 'awaiting' : 'upcoming'}
          />
        </CardContent>
      </Card>
      
      {(!aulasComAnexosAssinados || aulasComAnexosAssinados.length === 0) && (
        <div className="text-center py-20">
          <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Search className="w-8 h-8 text-slate-300" />
          </div>
          <p className="text-sm font-medium text-slate-400">Nenhuma aula encontrada para esses filtros</p>
          {search || status ? (
            <Link href="/professor/aulas" className="mt-4 inline-block text-xs font-medium text-blue-600 hover:underline">
              Limpar filtros
            </Link>
          ) : null}
        </div>
      )}
    </div>
  )
}
