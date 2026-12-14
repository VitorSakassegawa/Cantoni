import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { Toaster } from '@/components/ui/sonner'
import ServiceWorkerRegister from '@/components/pwa/ServiceWorkerRegister'
import { getSupabasePublicEnv } from '@/lib/env'
import ThemeProvider from '@/components/theme/ThemeProvider'
import './globals.css'

// The stylesheet always asked for Inter but nothing loaded it, so every device
// fell back to its own system font. Self-hosted by next/font: no request to Google at runtime.
const inter = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-inter' })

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
    { media: '(prefers-color-scheme: light)', color: '#1e3a8a' },
    { media: '(prefers-color-scheme: dark)', color: '#080d19' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { url, anonKey } = getSupabasePublicEnv()
  const serializedPublicEnv = JSON.stringify({ url, anonKey })

  return (
    <html lang="pt-BR" className={`h-full ${inter.variable}`} suppressHydrationWarning>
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
