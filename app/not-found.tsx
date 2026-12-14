import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Página não encontrada' }

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] p-6">
      <div className="glass-card w-full max-w-md rounded-[2rem] p-8 text-center">
        <p className="text-xs font-black uppercase tracking-widest text-blue-600">Erro 404</p>
        <h1 className="mt-2 text-2xl font-black tracking-tight text-slate-900">Página não encontrada</h1>
        <p className="mt-3 text-sm font-medium leading-relaxed text-slate-500">
          O endereço pode ter mudado ou o item não existe mais.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-2xl bg-blue-600 px-5 py-3 text-xs font-black uppercase tracking-widest text-white"
        >
          Voltar para o início
        </Link>
      </div>
    </main>
  )
}
