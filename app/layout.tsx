import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import { Toaster } from '@/components/ui/sonner'
import ServiceWorkerRegister from '@/components/pwa/ServiceWorkerRegister'
import { getSupabasePublicEnv } from '@/lib/env'
import ThemeProvider from '@/components/theme/ThemeProvider'
import './globals.css'

// Self-hosted by next/font: no request to Google at runtime.
const geist = Geist({ subsets: ['latin'], display: 'swap', variable: '--font-geist' })

export const metadata: Metadata = {
  // Each section sets its own title, so tabs and history entries can be told apart.
  title: { default: 'Cantoni English School', template: '%s | Cantoni English School' },
  description: 'Portal acadêmico e administrativo da Cantoni English School',
  applicationName: 'Cantoni English School',
  manifest: '/manifest.webmanifest',
  // Private portal: nothing here should appear in search results.
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Cantoni English School',
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f7f8' },
    { media: '(prefers-color-scheme: dark)', color: '#0b0c0e' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { url, anonKey } = getSupabasePublicEnv()
  const serializedPublicEnv = JSON.stringify({ url, anonKey })

  return (
    <html lang="pt-BR" className={`h-full ${geist.variable}`} suppressHydrationWarning>
      <body className="min-h-full">
        <script
          dangerouslySetInnerHTML={{
            __html: `window.__SUPABASE_PUBLIC_ENV__ = ${serializedPublicEnv};`,
          }}
        />
        <ThemeProvider>
          <ServiceWorkerRegister />
          {children}
          <Toaster position="top-center" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  )
}
