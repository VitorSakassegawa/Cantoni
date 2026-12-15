import { createClient } from '@/lib/supabase/server'
import { completedYearsSince, loyaltyDiscountPercent, LOYALTY_MAX_PERCENT } from '@/lib/loyalty'

/**
 * Mostra ao aluno o "tempo de casa" e o desconto de fidelidade conquistado
 * (aplicado nas próximas renovações). Retenção/motivação.
 */
export default async function LoyaltyCard({ alunoId }: { alunoId: string }) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('contratos')
    .select('data_inicio')
    .eq('aluno_id', alunoId)
    .order('data_inicio', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!data?.data_inicio) {
    return null
  }

  const now = new Date()
  const years = completedYearsSince(data.data_inicio, now)
  const percent = loyaltyDiscountPercent(data.data_inicio, now)
  const atCap = percent >= LOYALTY_MAX_PERCENT

  return (
    <p className="mt-4 text-sm text-slate-600">
      {percent > 0
        ? `Fidelidade: ${years} ano${years === 1 ? '' : 's'} de casa, com ${percent}% de desconto${atCap ? ' (o máximo)' : ''} na próxima renovação.`
        : 'Fidelidade: ao completar 1 ano de casa, você ganha 5% de desconto na renovação (até 15%).'}
    </p>
  )
}
