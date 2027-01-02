import { redirect } from 'next/navigation'
import { getSession } from '@/lib/supabase/session'

/**
 * Every screen under /professor belongs to the teacher. Half of them are client
 * pages or never compared the role, so a signed-in student could open them by
 * typing the address. The database already refused the data; this refuses the
 * screen too, including the live panel console.
 */
export default async function ProfessorLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getSession()
  if (!user) redirect('/login')
  if (profile?.role !== 'professor') redirect('/aluno')

  return children
}
