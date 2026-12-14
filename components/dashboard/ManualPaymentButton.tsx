'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatCurrency } from '@/lib/utils'
import { todayInSaoPaulo } from '@/lib/dates'
import {
  MANUAL_PAYMENT_METHODS,
  MANUAL_PAYMENT_METHOD_LABELS,
  type ManualPaymentMethod,
} from '@/lib/manual-payment'

interface ManualPaymentButtonProps {
  pagamentoId: number
  label: string
  valor: number
  mode: 'marcar' | 'reabrir'
}

export default function ManualPaymentButton({ pagamentoId, label, valor, mode }: ManualPaymentButtonProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [forma, setForma] = useState<ManualPaymentMethod>('dinheiro')
  const [dataPagamento, setDataPagamento] = useState('')

  function openDialog() {
    setDataPagamento(todayInSaoPaulo())
    setOpen(true)
  }

  async function submit() {
    setLoading(true)
    try {
      const response = await fetch('/api/professor/pagamentos/marcar-pago', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'reabrir'
            ? { pagamentoId, acao: 'reabrir' }
            : { pagamentoId, acao: 'marcar', forma, dataPagamento }
        ),
      })
      const result = (await response.json().catch(() => ({}))) as { error?: string }

      if (!response.ok) {
        throw new Error(result.error || 'Não foi possível concluir a operação.')
      }

      toast.success(mode === 'reabrir' ? 'Parcela reaberta.' : 'Pagamento registrado.')
      setOpen(false)
      router.refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível concluir a operação.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={openDialog}
        className="mt-3 h-9 w-full rounded-xl text-xs font-black uppercase tracking-widest"
      >
        {mode === 'reabrir' ? 'Desfazer pagamento' : 'Marcar como pago'}
      </Button>

      <Dialog open={open} onOpenChange={(next) => !loading && setOpen(next)}>
        <DialogContent className="sm:max-w-[440px] rounded-[2rem]">
          <DialogHeader>
            <DialogTitle className="tracking-tighter">
              {mode === 'reabrir' ? 'Desfazer pagamento?' : 'Registrar pagamento recebido'}
            </DialogTitle>
            <DialogDescription className="leading-relaxed">
              {label} · {formatCurrency(valor)}.{' '}
              {mode === 'reabrir'
                ? 'A parcela volta a ficar em aberto. Use apenas para corrigir um registro feito por engano.'
                : 'Use para valores recebidos fora do portal (dinheiro, boleto, PIX direto).'}
            </DialogDescription>
          </DialogHeader>

          {mode === 'marcar' ? (
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor={`forma-${pagamentoId}`}>Forma de pagamento</Label>
                <Select
                  id={`forma-${pagamentoId}`}
                  value={forma}
                  onChange={(event) => setForma((event.target as HTMLSelectElement).value as ManualPaymentMethod)}
                  disabled={loading}
                >
                  {MANUAL_PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {MANUAL_PAYMENT_METHOD_LABELS[method]}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`data-${pagamentoId}`}>Data em que recebeu</Label>
                <Input
                  id={`data-${pagamentoId}`}
                  type="date"
                  value={dataPagamento}
                  max={todayInSaoPaulo()}
                  onChange={(event) => setDataPagamento(event.target.value)}
                  disabled={loading}
                />
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={loading}>
              Voltar
            </Button>
            <Button type="button" onClick={submit} disabled={loading || (mode === 'marcar' && !dataPagamento)}>
              {loading ? 'Salvando...' : mode === 'reabrir' ? 'Desfazer' : 'Confirmar pagamento'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
