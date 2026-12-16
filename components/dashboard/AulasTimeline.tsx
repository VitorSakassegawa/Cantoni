'use client'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ChevronDown, ChevronUp } from 'lucide-react'
import AulaRow from './AulaRow'
import type { TimelineAula } from '@/lib/dashboard-types'

type TimelineFilter = 'upcoming' | 'awaiting' | 'reschedules' | 'completed'

const MATCHES: Record<TimelineFilter, (aula: TimelineAula) => boolean> = {
  upcoming: (aula) => ['agendada', 'confirmada'].includes(aula.status) && !aula.awaiting_completion,
  awaiting: (aula) => Boolean(aula.awaiting_completion),
  reschedules: (aula) => ['remarcada', 'pendente_remarcacao', 'pendente_remarcacao_rejeitada'].includes(aula.status),
  completed: (aula) => ['dada', 'finalizado'].includes(aula.status),
}

const EMPTY_MESSAGE: Record<TimelineFilter, string> = {
  upcoming: 'Nenhuma próxima aula registrada',
  awaiting: 'Nenhuma aula aguardando conclusão',
  reschedules: 'Nenhuma remarcação encontrada',
  completed: 'Nenhuma aula concluída encontrada',
}

interface Props {
  aulas: TimelineAula[]
  showStudentName?: boolean
  showContractType?: boolean
  isProfessor?: boolean
  defaultFilter?: TimelineFilter
}

export default function AulasTimeline({
  aulas,
  showStudentName = true,
  showContractType = true,
  isProfessor = false,
  defaultFilter = 'upcoming',
}: Props) {
  const [showAll, setShowAll] = useState(false)
  const [activeFilter, setActiveFilter] = useState<TimelineFilter>(() =>
    // With nothing ahead, open on the lessons that still need closing instead of an empty tab.
    defaultFilter === 'upcoming' && !aulas.some(MATCHES.upcoming) && aulas.some(MATCHES.awaiting)
      ? 'awaiting'
      : defaultFilter
  )
  const initialCount = 5

  const filteredAulas = useMemo(() => aulas.filter(MATCHES[activeFilter]), [activeFilter, aulas])

  const displayedAulas = showAll ? filteredAulas : filteredAulas.slice(0, initialCount)

  const countOf = (filter: TimelineFilter) => aulas.filter(MATCHES[filter]).length
  const awaitingCount = countOf('awaiting')

  const filterCards: Array<{ key: TimelineFilter; label: string; count: number }> = [
    { key: 'upcoming', label: 'Próximas', count: countOf('upcoming') },
    ...(awaitingCount > 0 || activeFilter === 'awaiting'
      ? [{ key: 'awaiting' as const, label: 'Aguardando conclusão', count: awaitingCount }]
      : []),
    { key: 'reschedules', label: 'Remarcações', count: countOf('reschedules') },
    { key: 'completed', label: 'Concluídas', count: countOf('completed') },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1 px-4 pt-4 sm:px-6">
        {filterCards.map((card) => (
          <button
            key={card.key}
            type="button"
            aria-pressed={activeFilter === card.key}
            onClick={() => {
              setActiveFilter(card.key)
              setShowAll(false)
            }}
            className={`h-9 rounded-lg px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              activeFilter === card.key
                ? 'bg-blue-50 font-medium text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {card.label} ({card.count})
          </button>
        ))}
      </div>

      {activeFilter === 'awaiting' && awaitingCount > 0 ? (
        <p className="px-4 text-sm text-slate-600 sm:px-6">
          {isProfessor
            ? 'O horário destas aulas já passou. Abra "Gerenciar Aula" para marcar como concluída ou falta.'
            : 'O horário destas aulas já passou. O professor ainda vai confirmar se elas aconteceram.'}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-xl border-none">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-slate-400">
                <th scope="col" className="whitespace-nowrap px-8 py-3 text-center text-sm font-medium">
                  Aula #
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-sm font-medium">
                  Data e horário
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-sm font-medium">
                  Status
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-sm font-medium">
                  Google Meet
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-sm font-medium">
                  Lição / conteúdo
                </th>
                {showContractType ? (
                  <th scope="col" className="whitespace-nowrap px-4 py-3 text-sm font-medium">
                    Tipo
                  </th>
                ) : null}
                {showStudentName ? (
                  <th scope="col" className="whitespace-nowrap px-4 py-3 text-sm font-medium">
                    Aluno
                  </th>
                ) : null}
                <th scope="col" className="px-4 py-3 pr-8 text-right text-sm font-medium">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedAulas.map((aula, index) => {
                const studentName =
                  aula.contracts?.profiles?.full_name || aula.contratos?.profiles?.full_name

                return (
                  <AulaRow
                    key={aula.id}
                    aula={aula}
                    index={index + 1}
                    isProfessor={isProfessor}
                    studentName={studentName}
                    showStudentName={showStudentName}
                    showContractType={showContractType}
                  />
                )
              })}
            </tbody>
          </table>

          {filteredAulas.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-sm text-slate-600">{EMPTY_MESSAGE[activeFilter]}</p>
            </div>
          ) : null}
        </div>
      </div>

      {filteredAulas.length > initialCount ? (
        <div className="flex justify-center border-t border-slate-50 bg-slate-50 p-6">
          <Button
            variant="ghost"
            onClick={() => setShowAll(!showAll)}
            className="gap-2"
          >
            {showAll ? (
              <>
                Ver menos <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                Ver todas as {filteredAulas.length} aulas <ChevronDown className="h-3 w-3" />
              </>
            )}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
