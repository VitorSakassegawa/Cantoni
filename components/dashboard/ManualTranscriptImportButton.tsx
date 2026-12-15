'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

type ImportResponse = {
  checked: number
  imported: number
  skipped: number
  failed: number
}

export default function ManualTranscriptImportButton({ compact = false }: { compact?: boolean } = {}) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleImport() {
    try {
      setLoading(true)

      const response = await fetch('/api/professor/aulas/importar-transcricoes', {
        method: 'POST',
      })
      const result = (await response.json()) as ImportResponse & { error?: string }

      if (!response.ok) {
        throw new Error(result.error || 'Falha ao rodar a importação manual.')
      }

      toast.success(
        `Importação concluída: ${result.imported} importada(s), ${result.skipped} pulada(s), ${result.failed} com falha.`
      )
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao importar transcrições.')
    } finally {
      setLoading(false)
    }
  }

  const importButton = (
    <Button
      type="button"
      onClick={handleImport}
      disabled={loading}
      variant="outline"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {loading ? 'Importando...' : 'Importar transcrições'}
    </Button>
  )

  if (compact) {
    return importButton
  }

  return (
    <div className="rounded-xl border border-blue-100 bg-blue-50/80 p-4">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium text-blue-500">
            Transcrições do Google Meet
          </p>
          <p className="text-sm font-medium text-slate-700">
            Busca a transcrição das aulas recentes e gera resumo, tarefa e flashcards.
          </p>
          <p className="text-xs text-slate-500">
            Vale para aulas que começaram há pelo menos 30 minutos.
          </p>
        </div>

        {importButton}
      </div>
    </div>
  )
}
