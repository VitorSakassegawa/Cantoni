import PageHeader from '@/components/dashboard/PageHeader'
import { getSession } from '@/lib/supabase/session'
import { redirect } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import AcademicCalendar from '@/components/dashboard/AcademicCalendar'


export default async function ProfessorCalendarioPage() {
  const { user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')

  return (
    <div className="space-y-10 pb-16 animate-fade-in">
      <PageHeader title="Calendário" description="Feriados e recessos" />

      <p className="max-w-3xl text-sm text-slate-600">
        Ao marcar um recesso ou férias, as aulas já agendadas no período passam para “pendente de remarcação” e os alunos recebem um aviso para sugerir outra data. Feriados nacionais são apenas informativos.
      </p>

      <Card className="glass-card overflow-hidden transition-colors">
        <CardContent className="p-4 sm:p-8">
          <AcademicCalendar isProfessor={true} />
        </CardContent>
      </Card>
    </div>
  )
}
