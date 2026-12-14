# Operations Notes

## Deployment environments

- `main` -> production (`cantonies.com.br`). Every merge deploys automatically.
- Every pull request gets a Vercel preview at a stable branch URL.

There is no staging environment and no separate database: **previews talk to the
production Supabase project.** Use a preview to look at screens, not to try out
writes, payments or migrations. Apply a migration to production only after the
code that needs it has been reviewed, and before or together with its deploy.

## Monitoring

- `/api/health` answers 200 when the app and the database are reachable. Point an
  uptime monitor at it.
- Sentry is wired in (`instrumentation*.ts`, `sentry.*.config.ts`) and stays off
  until `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN` are set in Vercel.
- Cron runs are recorded by `lib/cron-runner.ts`; a failed run answers 500, which
  shows up in the Vercel cron log.

## Vercel cron jobs

Cron configuration lives in `vercel.json`:

- `/api/cron/marcar-atrasados` daily at 06:00 UTC

Current operating model:

- Keep only `/api/cron/marcar-atrasados` as automatic cron on Vercel
- Run lesson reminders manually from `/professor/cron`
- Run Google Meet transcript imports manually from `/professor/cron` or `/professor/aulas`

Reason:

- On Vercel Hobby, cron jobs can only run once per day
- Vercel does not guarantee precise invocation timing inside the target hour
- Because of that, hourly reminders and transcript polling should not stay in `vercel.json`
- The professor dashboard now exposes these routines as authenticated manual operations

Authentication:

- Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`
- manual/local calls can still use `x-cron-secret: <CRON_SECRET>`

## Environment validation

Builds now fail fast when these core variables are missing:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL`
- `CPF_ENCRYPTION_KEY`

This prevents partially configured deployments from shipping a broken login flow.
