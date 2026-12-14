import { NextRequest, NextResponse } from 'next/server'
import { isValidCronRequest } from '@/lib/cron-security'
import { runMeetTranscriptImport } from '@/lib/meet-transcript-import'

function parseBoolean(value: string | null) {
  return value === '1' || value === 'true'
}

export const maxDuration = 60

export async function GET(request: NextRequest) {
  if (!isValidCronRequest(request.headers)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const url = new URL(request.url)
  const limit = Math.min(Number(url.searchParams.get('limit') || '20'), 50)
  const lookbackDays = Math.min(Number(url.searchParams.get('days') || '7'), 30)
  const force = parseBoolean(url.searchParams.get('force'))
  try {
    const result = await runMeetTranscriptImport({
      limit,
      lookbackDays,
      force,
    })

    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to import transcripts'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
