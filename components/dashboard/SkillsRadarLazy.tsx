'use client'

import dynamic from 'next/dynamic'

/**
 * The chart library is heavy and measures its container in the browser, so it
 * is loaded on the client only, after the rest of the page.
 */
const SkillsRadarLazy = dynamic(() => import('./SkillsRadar'), {
  ssr: false,
  loading: () => <div className="h-64 w-full animate-pulse rounded-3xl bg-slate-100" aria-hidden="true" />,
})

export default SkillsRadarLazy
