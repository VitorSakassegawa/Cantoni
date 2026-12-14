'use server'

import { generateAIAudio } from '@/lib/ai'
import { requireAuth } from '@/lib/auth'

// A flashcard word or short example sentence; anything longer is not a
// legitimate use and only burns TTS quota.
const MAX_AUDIO_TEXT_LENGTH = 200

type AIVocabularyAudioResult =
  | { success: true; audio: string }
  | { success: false; error: string }

export async function getAIVocabularyAudio(text: string): Promise<AIVocabularyAudioResult> {
  try {
    // Server actions are public HTTP endpoints: require a logged-in user.
    await requireAuth()

    const trimmed = typeof text === 'string' ? text.trim() : ''
    if (!trimmed || trimmed.length > MAX_AUDIO_TEXT_LENGTH) {
      return { success: false, error: 'Texto inválido para gerar áudio' }
    }

    const audioBase64 = await generateAIAudio(trimmed)
    if (!audioBase64) {
      return { success: false, error: 'Falha ao gerar áudio' }
    }

    return { success: true, audio: audioBase64 }
  } catch (error: unknown) {
    console.error('Error in getAIVocabularyAudio:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Falha ao gerar áudio',
    }
  }
}
