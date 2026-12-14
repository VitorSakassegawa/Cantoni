'use client'

import { ThemeProvider as NextThemesProvider } from 'next-themes'

/**
 * Light / dark / system. next-themes writes the class on <html> before paint,
 * so there is no flash of the wrong theme.
 */
export default function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="cantoni-theme"
    >
      {children}
    </NextThemesProvider>
  )
}
