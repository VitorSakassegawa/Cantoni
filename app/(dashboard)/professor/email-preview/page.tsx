import PageHeader from '@/components/dashboard/PageHeader'
import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { getEmailTemplatePreviews } from '@/lib/resend'

export const dynamic = 'force-dynamic'

export default async function EmailPreviewPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'professor') redirect('/aluno')

  const templates = getEmailTemplatePreviews()

  return (
    <div className="space-y-8 animate-fade-in pb-20">
      <PageHeader title="E-mails" description="Como cada e-mail automático chega para o aluno" />

      <ul className="grid gap-x-10 sm:grid-cols-2">
        {templates.map((template) => (
          <li key={template.slug} className="min-w-0 border-t border-slate-200">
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

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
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
