import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 15

const NO_STORE = { 'Cache-Control': 'no-store' }

/**
 * Public liveness probe for an external uptime monitor.
 *
 * It runs one cheap query against the database, which is the dependency that
 * went down unnoticed (a paused Supabase project). It returns no details: only
 * whether the app can reach its database.
 */
export async function GET() {
  try {
    const supabase = await createServiceClient()
    const { error } = await supabase.from('planos').select('id', { count: 'exact', head: true })

    if (error) {
      console.error('[health] database check failed:', error.message)
      return NextResponse.json({ status: 'unavailable' }, { status: 503, headers: NO_STORE })
    }

    return NextResponse.json({ status: 'ok' }, { headers: NO_STORE })
  } catch (error) {
    console.error('[health] database unreachable:', error instanceof Error ? error.message : error)
    return NextResponse.json({ status: 'unavailable' }, { status: 503, headers: NO_STORE })
  }
}
