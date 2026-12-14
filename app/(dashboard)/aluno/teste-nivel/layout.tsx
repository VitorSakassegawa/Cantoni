import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Teste de nível' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
