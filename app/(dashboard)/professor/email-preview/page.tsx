import PageHeader from '@/components/dashboard/PageHeader'
import { redirect } from 'next/navigation'

import { getSession } from '@/lib/supabase/session'
import { getEmailTemplatePreviews } from '@/lib/resend'

export const dynamic = 'force-dynamic'

export default async function EmailPreviewPage() {
  const { user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')

  const templates = getEmailTemplatePreviews()

  return (
    <div className="space-y-8 animate-fade-in pb-20">
      <PageHeader title="E-mails" description="Como cada e-mail automático chega para o aluno" />

      <ul className="surface grid gap-x-10 overflow-hidden px-5 sm:grid-cols-2">
        {templates.map((template) => (
          <li key={template.slug} className="-mt-px min-w-0 border-t border-slate-200">
            <a href={`#${template.slug}`} className="block py-3 hover:underline">
              <span className="block truncate text-sm font-medium text-slate-900">{template.name}</span>
              <span className="block truncate text-sm text-slate-600">{template.subject}</span>
            </a>
          </li>
        ))}
      </ul>

      <div className="space-y-10">
        {templates.map((template) => (
          <section key={template.slug} id={template.slug} className="space-y-4 scroll-mt-24">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{template.name}</h2>
              <p className="text-sm text-slate-600">Assunto: {template.subject}</p>
            </div>

            <div className="overflow-hidden surface">
              <iframe
                title={template.name}
                srcDoc={template.html}
                className="h-[920px] w-full bg-white"
              />
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
