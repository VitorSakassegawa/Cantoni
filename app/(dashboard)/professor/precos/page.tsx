import { getSession } from '@/lib/supabase/session'
import { redirect } from 'next/navigation'
import { getPricingSettings } from '@/lib/pricing'
import PricingSettingsClient from '@/components/dashboard/PricingSettingsClient'

export const dynamic = 'force-dynamic'

export default async function PrecosPage() {
  const { supabase, user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')

  const [pricing, { data: adjustments }] = await Promise.all([
    getPricingSettings(supabase),
    supabase
      .from('pricing_adjustments')
      .select('id, kind, percent, prices_before, prices_after, note, created_at')
      .order('created_at', { ascending: false })
      .limit(20),
  ])

  return <PricingSettingsClient initialPricing={pricing} adjustments={adjustments || []} />
}
