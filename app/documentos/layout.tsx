import type { Metadata } from 'next'
/**
 * Printable documents (contracts, declarations, reports) always render light,
 * whatever theme the portal is in: they are read on paper and signed.
 */
// Document titles become the suggested file name when saving as PDF, so they
// are used as written, without the site suffix.
export const metadata: Metadata = {
  title: { template: '%s', default: 'Documento - Cantoni English School' },
}

export default function DocumentosLayout({ children }: { children: React.ReactNode }) {
  return <div className="light min-h-screen">{children}</div>
}
