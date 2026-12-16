'use client'

import { useState } from 'react'
import Section from '@/components/dashboard/Section'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/utils'
import ReviewRescheduleModal, { type RescheduleModalLesson } from './ReviewRescheduleModal'
import Link from 'next/link'

interface RescheduleStudentProfile {
  full_name: string | null
}

interface RescheduleContract {
  aluno_id: string | null
  profiles?: RescheduleStudentProfile | null
}

interface RescheduleRequestItem extends RescheduleModalLesson {
  contratos?: RescheduleContract | null
  contracts?: RescheduleContract | null
}

interface Props {
  initialSolicitacoes: RescheduleRequestItem[]
}

export default function ReschedulingRequests({ initialSolicitacoes }: Props) {
  const [selectedAula, setSelectedAula] = useState<RescheduleRequestItem | null>(null)
  const [showModal, setShowModal] = useState(false)

  return (
    <>
      <Section id="remarcacoes" title="Pedidos de remarcação">
        <ul>
          {initialSolicitacoes.map((sol) => {
            const hasNovaData =
              sol.data_hora_solicitada && !formatDateTime(sol.data_hora_solicitada).includes('Não informada')
            const name = sol.contratos?.profiles?.full_name || 'Aluno'
            return (
              <li
                key={sol.id}
                className="flex flex-col gap-3 border-t border-slate-200 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <Link
                    href={`/professor/alunos/${sol.contracts?.aluno_id || sol.contratos?.aluno_id}`}
                    className="text-sm font-medium text-slate-900 hover:underline"
                  >
                    {name}
                  </Link>
                  <p className="text-sm text-slate-600">
                    De {formatDateTime(sol.data_hora)}{' '}
                    {hasNovaData ? `para ${formatDateTime(sol.data_hora_solicitada)}` : '(aguardando o aluno propor uma data)'}
                  </p>
                </div>
                {hasNovaData ? (
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Analisar remarcação de ${name}`}
                    onClick={() => {
                      setSelectedAula(sol)
                      setShowModal(true)
                    }}
                  >
                    Analisar
                  </Button>
                ) : null}
              </li>
            )
          })}
        </ul>
      </Section>

      {selectedAula && (
        <ReviewRescheduleModal 
          aula={selectedAula}
          open={showModal}
          onOpenChange={setShowModal}
        />
      )}
    </>
  )
}
