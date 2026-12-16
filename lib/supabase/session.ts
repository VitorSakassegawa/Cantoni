import 'server-only'
import { cache } from 'react'
import { createClient } from './server'

/**
 * The signed-in user and their profile, read once per request: the layout and
 * the page render in the same pass and share this result.
 *
 * The token is verified locally first (asymmetric keys), so the Auth check and
 * the profile read leave together instead of one after the other. `getUser`
 * stays the authority: a revoked session has no user, whatever the token says.
 */
export const getSession = cache(async () => {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) return { supabase, user: null, profile: null }

  const [
    {
      data: { user },
    },
    { data: profile },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('profiles')
      .select(
        'role, full_name, email, streak_count, best_streak, last_activity_date, cefr_level, placement_test_completed'
      )
      .eq('id', userId)
      .single(),
  ])

  return { supabase, user, profile: user ? profile : null }
})
