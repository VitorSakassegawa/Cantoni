/**
 * Printable documents (contracts, declarations, reports) always render light,
 * whatever theme the portal is in: they are read on paper and signed.
 */
export default function DocumentosLayout({ children }: { children: React.ReactNode }) {
  return <div className="light min-h-screen">{children}</div>
}
