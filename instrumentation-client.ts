// Sentry initialization for the browser. Runs before the app hydrates.
// No-op unless NEXT_PUBLIC_SENTRY_DSN is set.
import * as Sentry from '@sentry/nextjs'

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NODE_ENV,
  tracesSampleRate: 0.1,
  // Session Replay on errors only (cheap; great for debugging UI crashes like
  // the flashcard one). Tune/remove if you don't want replays.
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: 0,
})

// Replay is the heaviest part of the SDK. Load it after the page is up, and
// only when reporting is on, instead of shipping it in the first bundle.
if (dsn) {
  void import('@sentry/nextjs').then((lazySentry) => {
    Sentry.addIntegration(lazySentry.replayIntegration())
  })
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
