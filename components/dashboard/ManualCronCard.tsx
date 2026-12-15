'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

type ManualCronCardProps = {
  label: string
  title: string
  description: string
  details: string[]
  endpoint?: string
  actionLabel?: string
  resultKind?: 'default' | 'transcript'
  badge?: string
  disabled?: boolean
}

function getResultMessage(
  payload: Record<string, unknown>,
  resultKind: 'default' | 'transcript'
) {
  const sent = typeof payload.sent === 'number' ? payload.sent : null
  const updated = typeof payload.updated === 'number' ? payload.updated : null
  const imported = typeof payload.imported === 'number' ? payload.imported : null

  if (sent !== null) return `${sent} lembrete(s) enviados.`
  if (updated !== null) return `${updated} pagamento(s) atualizado(s) para atrasado.`
  if (imported !== null || resultKind === 'transcript') {
    const skipped = typeof payload.skipped === 'number' ? payload.skipped : 0
    const failed = typeof payload.failed === 'number' ? payload.failed : 0
    return `${imported || 0} transcript(s) importada(s), ${skipped} pulada(s), ${failed} com falha.`
  }

  return 'Rotina executada com sucesso.'
}

export default function ManualCronCard({
  label,
  title,
  description,
  details,
  endpoint,
  actionLabel = 'Rodar agora',
  resultKind = 'default',
  badge,
  disabled = false,
}: ManualCronCardProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [confirming, setConfirming] = useState(false)

  async function handleRun() {
    if (!endpoint || disabled) return

    try {
      setLoading(true)
      const response = await fetch(endpoint, { method: 'POST' })
      const payload = (await response.json()) as Record<string, unknown> & { error?: string }

      if (!response.ok) {
        throw new Error(payload.error || 'Falha ao executar a rotina manual.')
      }

      toast.success(getResultMessage(payload, resultKind))
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao executar a rotina manual.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 p-5 sm:p-6 md:flex-row md:items-start md:justify-between md:gap-10">
      <div className="min-w-0 space-y-2">
        <p className="text-sm text-slate-500">
          {label}
          {badge ? `, ${badge.toLowerCase()}` : ''}
        </p>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-slate-600">{description}</p>
        <details className="max-w-2xl text-sm text-slate-600">
          <summary className="min-h-6 cursor-pointer text-blue-700 hover:underline">Quando usar</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        </details>
      </div>

      {endpoint ? (
        <Button
          type="button"
          variant="outline"
          className="shrink-0"
          onClick={() => setConfirming(true)}
          disabled={loading || disabled}
          aria-label={`${actionLabel}: ${title}`}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {loading ? 'Executando...' : actionLabel}
        </Button>
      ) : (
        <p className="shrink-0 text-sm text-slate-500">Manual no menu</p>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Rodar agora: ${title}?`}
        description="A rotina é executada imediatamente e pode enviar e-mails aos alunos ou alterar registros."
        confirmLabel="Rodar agora"
        onConfirm={handleRun}
      />
    </section>
  )
}
