import 'server-only'
import * as Sentry from '@sentry/nextjs'
import { NextResponse } from 'next/server'
import { isValidCronRequest } from '@/lib/cron-security'

type CronJobOptions = {
  /** Stable identifier, also used as the Sentry monitor slug. */
  slug: string
  /** Crontab expression (UTC) when the job is scheduled in vercel.json. */
  schedule?: string
}

/**
 * Runs a cron job behind the shared-secret check and makes a failure visible:
 * the error is logged, reported to Sentry (when a DSN is configured) and
 * returned as a 500 with a JSON body. Previously an unhandled rejection only
 * surfaced as a generic platform error that nobody was watching.
 */
export async function runCronJob<TResult extends Record<string, unknown>>(
  headers: Headers,
  options: CronJobOptions,
  job: () => Promise<TResult>
) {
  let authorized = false
  try {
    authorized = isValidCronRequest(headers)
  } catch (error) {
    console.error(`[cron:${options.slug}] misconfigured`, error)
    Sentry.captureException(error, { tags: { cron: options.slug } })
    return NextResponse.json({ error: 'Cron misconfigured' }, { status: 500 })
  }

  if (!authorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const startedAt = Date.now()

  try {
    const run = () => job()
    const result = options.schedule
      ? await Sentry.withMonitor(options.slug, run, {
          schedule: { type: 'crontab', value: options.schedule },
          timezone: 'Etc/UTC',
          checkinMargin: 30,
          maxRuntime: 5,
        })
      : await run()

    console.info(`[cron:${options.slug}] ok`, { durationMs: Date.now() - startedAt, ...result })
    return NextResponse.json({ ok: true, ...result })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error'
    console.error(`[cron:${options.slug}] failed`, { durationMs: Date.now() - startedAt, message })
    Sentry.captureException(error, { tags: { cron: options.slug } })
    await Sentry.flush(2000).catch(() => false)
    return NextResponse.json({ ok: false, error: 'Cron job failed' }, { status: 500 })
  }
}
