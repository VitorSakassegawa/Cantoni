import PageHeader from '@/components/dashboard/PageHeader'
import { getSession } from '@/lib/supabase/session'
import { redirect } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import AcademicCalendar from '@/components/dashboard/AcademicCalendar'


export default async function AlunoCalendarioPage() {
  const { user } = await getSession()
  if (!user) redirect('/login')

  return (
    <div className="space-y-10 pb-16 animate-fade-in">
      <PageHeader title="Calendário" description="Feriados nacionais e recessos do professor" />

      <p className="max-w-3xl text-sm text-slate-600">
        Se uma aula sua cair em um recesso, você recebe um aviso para sugerir outra data.
      </p>

      <Card className="glass-card overflow-hidden transition-colors">
        <CardContent className="p-4 sm:p-8">
          <AcademicCalendar isProfessor={false} />
        </CardContent>
      </Card>
    </div>
  )
}
