import Link from 'next/link'
import type { ReactNode } from 'react'

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-slate-700">{children}</div>
    </section>
  )
}

export default function LegalPage({
  title,
  updatedAt,
  children,
}: {
  title: string
  updatedAt: string
  children: ReactNode
}) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:py-16">
      <article className="mx-auto max-w-3xl space-y-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <header className="space-y-2 border-b border-slate-100 pb-6">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Cantoni English School</p>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
          <p className="text-xs text-slate-500">Última atualização: {updatedAt}</p>
        </header>

        {children}

        <footer className="flex flex-wrap gap-4 border-t border-slate-100 pt-6 text-sm font-semibold text-blue-700">
          <Link href="/privacidade" className="hover:underline">
            Política de Privacidade
          </Link>
          <Link href="/termos" className="hover:underline">
            Termos de Uso
          </Link>
          <Link href="/login" className="hover:underline">
            Voltar ao portal
          </Link>
        </footer>
      </article>
    </main>
  )
}
