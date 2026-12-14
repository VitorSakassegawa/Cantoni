import { NextRequest } from 'next/server'
import { runCronJob } from '@/lib/cron-runner'
import { runMarkOverduePayments } from '@/lib/overdue-payments'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Keep the schedule in sync with vercel.json.
export async function GET(request: NextRequest) {
  return runCronJob(request.headers, { slug: 'marcar-atrasados', schedule: '0 6 * * *' }, () =>
    runMarkOverduePayments()
  )
}
