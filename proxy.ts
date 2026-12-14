import type { NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    // Static assets never need a session: skipping them saves an auth round trip
    // per image (the logo is on every page).
    '/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|pwa-icon|manifest.webmanifest|robots.txt|sw.js|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)',
  ],
}
