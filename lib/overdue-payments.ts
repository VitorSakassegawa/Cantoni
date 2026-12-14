import 'server-only'
import { createServiceClient } from '@/lib/supabase/server'
import { todayInSaoPaulo } from '@/lib/dates'

export async function runMarkOverduePayments() {
  const supabase = await createServiceClient()
  const today = todayInSaoPaulo()

  const { data, error } = await supabase
    .from('pagamentos')
    .update({ status: 'atrasado' })
    .eq('status', 'pendente')
    .lt('data_vencimento', today)
    .select('id')

  if (error) {
    throw new Error(error.message)
  }

  return {
    updated: data?.length || 0,
  }
}
