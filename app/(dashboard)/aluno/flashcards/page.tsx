import PageHeader from '@/components/dashboard/PageHeader'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import FlashcardReview from '@/components/dashboard/FlashcardReview'
import AddFlashcardForm from '@/components/dashboard/AddFlashcardForm'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import { LEECH_THRESHOLD } from '@/lib/flashcards-srs'

export default async function FlashcardsPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const DAILY_REVIEW_CAP = 30
  const now = new Date().toISOString()

  // Most-overdue first, capped per session so a student returning after a long
  // break isn't buried under every overdue card at once. Leeches (lapses >=
  // threshold) are auto-suspended from the rotation — they're surfaced in the
  // dedicated panel below instead of churning here.
  const { data: dueCards } = await supabase
    .from('flashcards')
    .select('*')
    .eq('aluno_id', user.id)
    .lte('next_review', now)
    .lt('lapses', LEECH_THRESHOLD)
    .order('next_review', { ascending: true })
    .limit(DAILY_REVIEW_CAP)

  const { count: dueCount } = await supabase
    .from('flashcards')
    .select('id', { count: 'exact', head: true })
    .eq('aluno_id', user.id)
    .lte('next_review', now)
    .lt('lapses', LEECH_THRESHOLD)

  const { count: totalCount } = await supabase
    .from('flashcards')
    .select('id', { count: 'exact', head: true })
    .eq('aluno_id', user.id)

  // Leeches: cards that keep being failed. Tolerant of the `lapses` column not
  // existing yet (pre-migration) — on error we just show no leech section.
  const { data: leechRows } = await supabase
    .from('flashcards')
    .select('id, word, translation, lapses')
    .eq('aluno_id', user.id)
    .gte('lapses', LEECH_THRESHOLD)
    .order('lapses', { ascending: false })
    .limit(10)
  const leechCards = (leechRows ?? []) as Array<{ id: string; word: string; translation: string; lapses: number }>

  return (
    <div className="space-y-10 animate-fade-in pb-16">
      <PageHeader
        title="Flashcards"
        description={`${dueCount || 0} para revisar hoje, ${totalCount || 0} no seu banco de palavras`}
      />

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {dueCards && dueCards.length > 0 ? (
            <div className="space-y-4">
              {(dueCount || 0) > dueCards.length && (
                <p className="rounded-lg border border-blue-100 bg-blue-50 px-5 py-3 text-xs font-semibold text-blue-700">
                  Mostrando {dueCards.length} de {dueCount} palavras pendentes nesta sessão. Conclua estas e volte para revisar o restante.
                </p>
              )}
              <FlashcardReview cards={dueCards} />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
              <h2 className="text-base font-semibold text-slate-900">Nada para revisar agora</h2>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                Volte mais tarde ou adicione palavras que foram difíceis na sua última aula. Elas voltam para revisão
                na hora certa.
              </p>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold text-slate-900">Adicionar palavra</CardTitle>
            </CardHeader>
            <CardContent>
              <AddFlashcardForm />
            </CardContent>
          </Card>

          {leechCards.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-base font-semibold text-slate-900">Palavras difíceis</h2>
              <p className="text-sm text-slate-600">
                Saíram da revisão automática porque você errou várias vezes. Revise com calma e comente na próxima aula.
              </p>
              <ul>
                {leechCards.map((card) => (
                  <li key={card.id} className="flex items-center justify-between gap-4 border-t border-slate-200 py-2">
                    <span className="text-sm font-medium text-slate-800">{card.word}</span>
                    <span className="text-sm text-slate-600">{card.translation}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="border-t border-slate-200 pt-4 text-sm text-slate-600">
            Palavras que você marca como difíceis voltam logo; as fáceis levam semanas para reaparecer.
          </p>
        </div>
      </div>
    </div>
  )
}
