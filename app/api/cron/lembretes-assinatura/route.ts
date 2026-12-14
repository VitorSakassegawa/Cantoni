import { NextRequest } from 'next/server'
import { runCronJob } from '@/lib/cron-runner'
import { runSignatureReminders } from '@/lib/signature-reminders'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  return runCronJob(request.headers, { slug: 'lembretes-assinatura' }, () => runSignatureReminders())
}
