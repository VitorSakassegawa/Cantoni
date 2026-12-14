import { ImageResponse } from 'next/og'

/**
 * Install icons for the PWA manifest, one real image per declared size.
 * `maskable` keeps the letter inside the safe zone (the centre 80%), because
 * launchers crop that variant to a circle or squircle.
 */
const VARIANTS: Record<string, { size: number; fontRatio: number }> = {
  '192': { size: 192, fontRatio: 0.43 },
  '512': { size: 512, fontRatio: 0.43 },
  maskable: { size: 512, fontRatio: 0.3 },
}

export function generateStaticParams() {
  return Object.keys(VARIANTS).map((variant) => ({ variant }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params
  const config = VARIANTS[variant]
  if (!config) return new Response('Not found', { status: 404 })

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(135deg, #1e3a8a 0%, #3b82f6 100%)',
          color: 'white',
          fontSize: Math.round(config.size * config.fontRatio),
          fontWeight: 800,
          letterSpacing: '-0.08em',
        }}
      >
        C
      </div>
    ),
    { width: config.size, height: config.size }
  )
}
