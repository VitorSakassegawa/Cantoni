import Link from 'next/link'
import type { Route } from 'next'

/** Shown in place of a contract form when there is no contract it can act on. */
export default function ContractUnavailable({
  title,
  message,
  alunoId,
}: {
  title: string
  message: string
  alunoId: string
}) {
  return (
    <div className="max-w-4xl mx-auto p-6 sm:p-20 text-center">
      <h1 className="text-2xl font-black text-slate-900 tracking-tight">{title}</h1>
      <p className="mt-3 text-slate-500 font-medium">{message}</p>
      <Link
        href={`/professor/alunos/${alunoId}` as Route}
        className="mt-4 inline-flex min-h-6 items-center font-semibold text-blue-700 hover:underline"
      >
        Voltar ao aluno
      </Link>
    </div>
  )
}
