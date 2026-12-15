const PROFESSOR_STEPS = [
  { title: 'Emitir', text: 'Congele a versão do contrato no portal.' },
  { title: 'Baixar PDF', text: 'Use a opção de impressão e salve em PDF.' },
  { title: 'Enviar no ZapSign', text: 'Suba o PDF manualmente para coletar as assinaturas.' },
  { title: 'Validade externa', text: 'A assinatura jurídica válida fica registrada na plataforma externa.' },
]

export default function ExternalSignatureGuide({
  audience = 'professor',
  compact = false,
}: {
  audience?: 'professor' | 'student'
  compact?: boolean
}) {
  if (compact) {
    return (
      <details className="rounded-xl border border-slate-200 bg-white px-6 py-4 text-sm text-slate-600">
        <summary className="min-h-6 cursor-pointer font-medium text-slate-900">
          Como enviar o contrato para assinatura no ZapSign
        </summary>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          {PROFESSOR_STEPS.map((step) => (
            <li key={step.title}>
              <span className="font-medium text-slate-900">{step.title}:</span> {step.text}
            </li>
          ))}
        </ol>
        <p className="mt-3">Plano gratuito do ZapSign: até 5 documentos por mês, com lembretes e trilha de auditoria.</p>
      </details>
    )
  }

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-6">
      <h3 className="text-base font-semibold text-slate-900">
        {audience === 'professor' ? 'Assinatura externa via ZapSign' : 'Assinatura formal do contrato'}
      </h3>

      {audience === 'professor' ? (
        <>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
            Como a conta gratuita do ZapSign não oferece API, o processo é manual: emita o contrato aqui na plataforma,
            baixe o PDF pronto e envie o arquivo para assinatura na plataforma externa.
          </p>
          <ol className="grid gap-x-6 gap-y-3 md:grid-cols-4">
            {PROFESSOR_STEPS.map((step, index) => (
              <li key={step.title} className="border-t border-slate-200 pt-3">
                <p className="text-sm font-medium text-slate-900">
                  {index + 1}. {step.title}
                </p>
                <p className="mt-1 text-sm text-slate-600">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="text-sm text-slate-500">
            Plano gratuito do ZapSign: até 5 documentos por mês, com notificações de status, lembretes e trilha de
            auditoria no próprio ZapSign.
          </p>
        </>
      ) : (
        <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
          O aceite digital mostrado no portal serve como registro operacional interno. Quando a escola optar por
          assinatura formal, a versão válida do contrato será enviada para assinatura em plataforma externa, como o
          ZapSign. Nesse caso, a trilha jurídica de assinatura passa a valer pela ferramenta utilizada, e não apenas
          pelo aceite interno exibido aqui.
        </p>
      )}
    </section>
  )
}
