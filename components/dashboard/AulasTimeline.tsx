'use client'

import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ChevronDown, ChevronUp } from 'lucide-react'
import AulaRow from './AulaRow'
import type { TimelineAula } from '@/lib/dashboard-types'

type TimelineFilter = 'upcoming' | 'reschedules' | 'completed'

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
  const [activeFilter, setActiveFilter] = useState<TimelineFilter>(defaultFilter)
  const initialCount = 5

  const filteredAulas = useMemo(() => {
    if (activeFilter === 'upcoming') {
      return aulas.filter((aula) => ['agendada', 'confirmada'].includes(aula.status))
    }

    if (activeFilter === 'reschedules') {
      return aulas.filter((aula) =>
        ['remarcada', 'pendente_remarcacao', 'pendente_remarcacao_rejeitada'].includes(aula.status)
      )
    }

    return aulas.filter((aula) => ['dada', 'finalizado'].includes(aula.status))
  }, [activeFilter, aulas])

  const displayedAulas = showAll ? filteredAulas : filteredAulas.slice(0, initialCount)

  const summary = useMemo(() => {
    const upcoming = aulas.filter((aula) => ['agendada', 'confirmada'].includes(aula.status)).length
    const reschedules = aulas.filter((aula) =>
      ['remarcada', 'pendente_remarcacao', 'pendente_remarcacao_rejeitada'].includes(aula.status)
    ).length
    const completed = aulas.filter((aula) => ['dada', 'finalizado'].includes(aula.status)).length

    return { upcoming, reschedules, completed }
  }, [aulas])

  const filterCards: Array<{
    key: TimelineFilter
    label: string
    count: number
  }> = [
    {
      key: 'upcoming',
      label: 'Próximas',
      count: summary.upcoming,
    },
    {
      key: 'reschedules',
      label: 'Remarcações',
      count: summary.reschedules,
    },
    {
      key: 'completed',
      label: 'Concluídas',
      count: summary.completed,
    },
  ]

  const emptyMessage =
    activeFilter === 'upcoming'
      ? 'Nenhuma próxima aula registrada'
      : activeFilter === 'reschedules'
        ? 'Nenhuma remarcação encontrada'
        : 'Nenhuma aula concluída encontrada'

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
              <p className="text-sm text-slate-600">{emptyMessage}</p>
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
