import { STUDENT_TOKEN, pseudonymizeStudent, restoreStudent } from './pseudonymize'
import 'server-only'
import { ApiError, GoogleGenAI } from '@google/genai'
import { normalizeSkillScores } from './lesson-skills'

type LessonAnalysisParsed = {
  summary_en?: string | null
  summary_pt?: string | null
  vocabulary?: Array<{
    word: string
    translation: string
    example?: string
  }>
  homework?: string | null
  due_date?: string | null
  skill_scores?: {
    speaking?: number | null
    listening?: number | null
    reading?: number | null
    writing?: number | null
  } | null
}

function getGenAI() {
  const apiKey = process.env.GEMINI_API_KEY || ''
  if (!apiKey) {
    console.error('CRITICAL: GEMINI_API_KEY is not defined!')
    throw new Error('Configuração de IA incompleta (API Key ausente). No Vercel, adicione GEMINI_API_KEY.')
  }
  // Pin v1beta, the version the previous SDK talked to. This SDK defaults to
  // v1, which rejects speechConfig (text-to-speech) with a 400.
  return new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } })
}

// Text models and TTS models have different capabilities and must be configured separately.
const PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash-lite'
// Last-resort fallback. Use the rolling `-latest` alias so it tracks the current
// stable Flash model and never 404s when a specific version is retired.
// (The previous gemini-1.5-* models were silently retired by Google → 404.)
const STABLE_FALLBACK = process.env.GEMINI_STABLE_FALLBACK_MODEL || 'gemini-flash-latest'

// TTS fallback chain. The *-flash-tts models respond in ~3s and are on the free
// tier; the *-pro-preview-tts model has a tiny free-tier quota that exhausts
// quickly (429), so it is only a last resort — NOT the first fallback.
// Order swapped in Dec 2026: 2.5-flash-preview-tts was hanging until the 45s
// timeout while 3.1-flash-tts-preview answered in ~3s, so the newer one goes first.
const AUDIO_MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.1-flash-tts-preview'
const AUDIO_FALLBACK = process.env.GEMINI_TTS_FALLBACK_MODEL || 'gemini-2.5-flash-preview-tts'
const AUDIO_STABLE_FALLBACK = process.env.GEMINI_TTS_FALLBACK2_MODEL || 'gemini-2.5-pro-preview-tts'
const AUDIO_VOICE = process.env.GEMINI_TTS_VOICE || 'Kore'

const TEXT_GENERATION_TIMEOUT_MS = Number(process.env.GEMINI_TEXT_TIMEOUT_MS || 60000)
const AUDIO_GENERATION_TIMEOUT_MS = Number(process.env.GEMINI_TTS_TIMEOUT_MS || 45000)

// --- Free-tier protection: concurrency gate + transient-error backoff ---------
// Gemini's free tier caps requests per minute (e.g. 10 RPM on 2.5-flash) on a
// quota shared across the whole Google Cloud project. Two safeguards:
//   1. A concurrency gate so a burst (many students starting at once, or the
//      batch lesson-summary import) is serialized instead of fired in parallel.
//      NOTE: serverless runs many instances, so this caps bursts *within one
//      instance*; cross-instance collisions are absorbed by the backoff below.
//   2. Exponential backoff that retries the SAME model on a 429/503 before the
//      caller falls back to a weaker model — switching models does NOT help a
//      429, because the quota is per-project, not per-model.
const MAX_CONCURRENCY = Math.max(1, Number(process.env.GEMINI_MAX_CONCURRENCY || 4))
const MAX_RETRIES = Math.max(0, Number(process.env.GEMINI_MAX_RETRIES || 2))
const RETRY_BASE_DELAY_MS = Number(process.env.GEMINI_RETRY_BASE_MS || 1500)

let availableSlots = MAX_CONCURRENCY
const slotQueue: Array<() => void> = []

function acquireSlot(): Promise<void> {
  if (availableSlots > 0) {
    availableSlots -= 1
    return Promise.resolve()
  }
  return new Promise<void>((resolve) => slotQueue.push(resolve))
}

function releaseSlot() {
  const next = slotQueue.shift()
  if (next) {
    // Hand the permit straight to the next waiter (count stays consumed).
    next()
  } else {
    availableSlots += 1
  }
}

function isTransientError(error: unknown): boolean {
  if (error instanceof ApiError && [429, 500, 503].includes(error.status)) return true
  const message = (error instanceof Error ? error.message : String(error || '')).toLowerCase()
  return (
    message.includes('429') ||
    message.includes('rate limit') ||
    message.includes('quota') ||
    message.includes('resource_exhausted') ||
    message.includes('exhausted') ||
    message.includes('503') ||
    message.includes('500') ||
    message.includes('unavailable') ||
    message.includes('overloaded')
  )
}

async function withBackoff<T>(fn: () => Promise<T>, label: string): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      // Only a transient (429/503) error is worth retrying the same model; a
      // 404/permission error should fall through to the caller's model fallback.
      if (attempt === MAX_RETRIES || !isTransientError(error)) {
        break
      }
      const delay = RETRY_BASE_DELAY_MS * 2 ** attempt
      console.warn(
        `[gemini] transient error on ${label} (attempt ${attempt + 1}/${MAX_RETRIES + 1}); retrying in ${delay}ms`
      )
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
  throw lastError
}

// Runs a Gemini call through the concurrency gate AND the backoff policy.
async function runGeminiCall<T>(label: string, fn: () => Promise<T>): Promise<T> {
  await acquireSlot()
  try {
    return await withBackoff(fn, label)
  } finally {
    releaseSlot()
  }
}

// Upper bound on a single answer. Generous on purpose: 2.5 models spend part
// of it on thinking, and a truncated JSON answer is useless. It only stops a
// runaway generation.
const MAX_OUTPUT_TOKENS = 16384

/**
 * Runs one request with a hard deadline. Unlike racing a timer, aborting
 * actually cancels the HTTP request, so a hung call stops holding a connection
 * (and a concurrency slot's worth of quota) after the caller has moved on.
 */
async function withDeadline<T>(modelName: string, timeoutMs: number, run: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await run(controller.signal)
  } catch (error) {
    if (controller.signal.aborted) throw new Error(`Timeout with ${modelName}`)
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function callTextModelOnce(
  modelName: string,
  prompt: string,
  responseMimeType: string
): Promise<string> {
  const genAI = getGenAI()
  // Bound the call so a hung request can't block a whole import batch; on
  // timeout we fall through to the fallback model below.
  const response = await withDeadline(modelName, TEXT_GENERATION_TIMEOUT_MS, (abortSignal) =>
    genAI.models.generateContent({
      model: modelName,
      contents: prompt,
      config: { responseMimeType, maxOutputTokens: MAX_OUTPUT_TOKENS, abortSignal },
    })
  )
  return response.text ?? ''
}

export async function generateAIContent(
  prompt: string,
  modelName: string = PRIMARY_MODEL,
  responseMimeType: string = 'text/plain'
) {
  try {
    return await runGeminiCall(modelName, () => callTextModelOnce(modelName, prompt, responseMimeType))
  } catch (error: unknown) {
    console.error(`Error with model ${modelName}:`, error)

    // After exhausting same-model retries, step down to a weaker model. This
    // handles persistent failures (404/permission), NOT 429s — those were
    // already retried in place by withBackoff above.
    if (modelName === PRIMARY_MODEL) {
      console.log(`Retrying with fallback model: ${FALLBACK_MODEL}`)
      return generateAIContent(prompt, FALLBACK_MODEL, responseMimeType)
    }

    if (modelName === FALLBACK_MODEL) {
      console.log(`Retrying with stable fallback: ${STABLE_FALLBACK}`)
      return generateAIContent(prompt, STABLE_FALLBACK, responseMimeType)
    }

    throw error
  }
}

async function callFileModelOnce(
  modelName: string,
  prompt: string,
  file: { mimeType: string; dataBase64: string },
  responseMimeType: string
): Promise<string> {
  const genAI = getGenAI()
  const response = await withDeadline(modelName, TEXT_GENERATION_TIMEOUT_MS, (abortSignal) =>
    genAI.models.generateContent({
      model: modelName,
      contents: [
        {
          role: 'user',
          parts: [{ inlineData: { mimeType: file.mimeType, data: file.dataBase64 } }, { text: prompt }],
        },
      ],
      config: { responseMimeType, maxOutputTokens: MAX_OUTPUT_TOKENS, abortSignal },
    })
  )
  return response.text ?? ''
}

// Multimodal variant of generateAIContent (e.g. PDF extraction). Shares the
// same concurrency gate, 429 backoff and model fallback chain.
export async function generateAIContentFromFile(
  prompt: string,
  file: { mimeType: string; dataBase64: string },
  modelName: string = PRIMARY_MODEL,
  responseMimeType: string = 'application/json'
): Promise<string> {
  try {
    return await runGeminiCall(modelName, () => callFileModelOnce(modelName, prompt, file, responseMimeType))
  } catch (error: unknown) {
    console.error(`Error with model ${modelName} (file input):`, error)

    if (modelName === PRIMARY_MODEL) {
      return generateAIContentFromFile(prompt, file, FALLBACK_MODEL, responseMimeType)
    }
    if (modelName === FALLBACK_MODEL) {
      return generateAIContentFromFile(prompt, file, STABLE_FALLBACK, responseMimeType)
    }
    throw error
  }
}

export async function generateLessonSummary(notes: string) {
  const prompt = `
    Você é um assistente de ensino de inglês de alta qualidade para a Cantoni English School.
    Resuma as seguintes notas de aula de forma amigável, motivadora e extremamente organizada para o aluno.
    
    Notas da Aula:
    "${notes}"
    
    O seu retorno deve ser em Markdown e conter as seguintes seções:
    1. **Resumo da Aula (TL;DR)**: Uma frase curta e motivadora sobre o que foi visto.
    2. **Principais Tópicos**: Bullet points dos assuntos gramaticais ou conversas.
    3. **Vocabulário Novo**: Uma lista de palavras/expressões chave com tradução curta.
    4. **Dica de Estudo Personalizada**: Uma sugestão de como praticar o que foi visto.
    5. **Dever de Casa**: Reforçar se há algo pendente.
    
    Mantenha o tom premium, encorajador e profissional. Use emojis de forma moderada.
    Responda apenas com o Markdown do resumo.
  `
  return generateAIContent(prompt)
}

type LessonAnalysisStudentInfo = {
  name: string
  level: string
  lessonType: string
  date: string
  durationMinutes?: number | null
}

function finalizeLessonSummary(
  summary: string,
  studentInfo: LessonAnalysisStudentInfo,
  locale: 'pt' | 'en'
) {
  const durationLabel = `${studentInfo.durationMinutes || 45} min`
  const titleLabel =
    locale === 'pt'
      ? `### 📘 Resumo da Aula - ${studentInfo.name}`
      : `### 📘 Lesson Summary - ${studentInfo.name}`

  return summary
    .replace(/###\s*📘\s*Resumo da Aula\s*[–-]\s*APRO/gi, titleLabel)
    .replace(/###\s*📘\s*Lesson Summary\s*[–-]\s*APRO/gi, titleLabel)
    .replace(/###\s*📘\s*Resumo da Aula\s*[–-]\s*[^\n]+/i, locale === 'pt' ? titleLabel : '$&')
    .replace(/###\s*📘\s*Lesson Summary\s*[–-]\s*[^\n]+/i, locale === 'en' ? titleLabel : '$&')
    .replace(/\[XX min\]/g, durationLabel)
    .replace(/\*\*Data:\*\*\s*\[DD\/MM\/YYYY\]/g, `**Data:** ${studentInfo.date}`)
    .replace(/\*\*Date:\*\*\s*\[DD\/MM\/YYYY\]/g, `**Date:** ${studentInfo.date}`)
    .replace(/\*\*Duração:\*\*\s*\[[^\]]+\]/g, `**Duração:** ${durationLabel}`)
    .replace(/\*\*Duration:\*\*\s*\[[^\]]+\]/g, `**Duration:** ${durationLabel}`)
    .trim()
}

function normalizeHomeworkValue(value?: string | null) {
  if (!value) {
    return null
  }

  const trimmedValue = value.trim()
  const genericHomeworkPatterns = [
    /^not observed\.?$/i,
    /^not defined\.?$/i,
    /^the homework is (actually )?the next slide\.?$/i,
    /^homework (is )?(on|in) the next slide\.?$/i,
    /^the teacher will explain the homework\.?$/i,
  ]

  if (!trimmedValue || genericHomeworkPatterns.some((pattern) => pattern.test(trimmedValue))) {
    return null
  }

  return trimmedValue
}

// The model is asked for YYYY-MM-DD, but it can hallucinate prose or a bad
// date. Only accept a real calendar date so it can't break the date column.
function normalizeDueDate(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return null
  }
  const trimmed = value.trim()
  const parsed = new Date(`${trimmed}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }
  // Guard against things like 2026-13-40 that regex passes but Date rolls over.
  return parsed.toISOString().slice(0, 10) === trimmed ? trimmed : null
}

export async function generateLessonAnalysisV2(notes: string, studentInfo: LessonAnalysisStudentInfo) {
  // The student's name never leaves for the AI provider: it is replaced by a
  // token in the transcript and the prompt, and restored in the response.
  const safeNotes = pseudonymizeStudent(notes, studentInfo.name)
  const prompt = `
    You are an expert English language assistant specialized in transforming lesson transcripts into structured learning summaries.
    Your task is to convert raw transcripts from 1:1 English lessons into a standardized lesson summary.

    STRICT RULES:
    - Always follow the exact template structure provided.
    - Do NOT invent or assume information that is not present in the transcript.
    - If information is missing, write "Not observed".
    - Keep the language clear, simple, and professional.
    - Adapt explanations to the student level (${studentInfo.level}).
    - Be concise and objective.
    - Avoid repetition.
    - The transcript is an AUTOMATIC speech-to-text capture. It is full of
      transcription errors: misheard words, wrong/garbled proper nouns, broken
      fragments, and duplicated filler words ("the the", "but but", "Okay. Okay.").
      These are NOT the student's mistakes — IGNORE them entirely. Never list a
      transcription artifact, a misheard word, a wrong name, or a repeated filler
      as a correction.
    - Only flag GENUINE English learner mistakes the student actually made:
      grammar, verb tense, subject-verb agreement, word choice, collocation,
      prepositions, or natural phrasing.
    - Vocabulary must be relevant and actually used during the lesson.
    - Corrections must include a short explanation.
    - Do NOT skip any section of the template.
    - Use tables exactly where specified.
    - The lesson title MUST use the student name provided in the context.
    - The student is identified by the literal token ${STUDENT_TOKEN}. Write that token exactly, unchanged, wherever the student's name belongs.
    - Never use placeholders such as "APRO".
    - The duration must use the real duration provided in the context.
    - If the teacher assigns homework, capture it clearly.
    - If a deadline is explicitly mentioned in natural language, convert it to YYYY-MM-DD.

    Student Name: ${STUDENT_TOKEN}
    Level: ${studentInfo.level}
    Lesson Type: ${studentInfo.lessonType}
    Duration: ${studentInfo.durationMinutes || 45} minutes
    Date: ${studentInfo.date}

    Transcript:
    "${safeNotes}"

    IMPORTANT: You must return a JSON object with the following fields:
    - "summary_en": The full summary in English (Markdown).
    - "summary_pt": The full summary in Portuguese (Markdown).
    - "vocabulary": A list of objects { "word": string, "translation": string, "example": string }.
    - "homework": A string describing the homework task mentioned.
    - "due_date": A string (YYYY-MM-DD) if a deadline was explicitly mentioned, otherwise null.
    - "skill_scores": An object estimating the student's level (integer 1–10, where the
      student's CEFR level ${studentInfo.level} is the anchor) for the four skills:
      { "speaking": n, "listening": n, "reading": n, "writing": n }.
      CRITICAL: only score a skill that was ACTUALLY exercised/observable in THIS lesson.
      A 1:1 conversation lesson usually shows speaking and listening; reading/writing are
      often NOT observable. Set a skill to null when you did not observe it — never guess.

    For tables inside the summaries, ensure they are perfectly valid Markdown with header separators (e.g., | :--- | :--- |).
    Do NOT add empty columns at the end. Use exactly the columns specified.

    TEMPLATE:
    ### 📘 Resumo da Aula – APRO

    **Data:** [DD/MM/YYYY]  
    **Nível:** [Level]  
    **Tipo de Aula:** [Type]  
    **Duração:** [XX min]

    ---
    
    ### 🎯 Objetivo da Aula
    [One or two sentences describing the main goals]

    ---

    ### 🧠 O Que Cobrimos
    * **[Topic Name]:** [Description].
    * **[Topic Name]:** [Description].

    ---

    ### 🗣️ Vocabulário & Expressões
    * **[Word]:** [Translation]. *Exemplo: [Example sentence]*
    * **[Word]:** [Translation]. *Exemplo: [Example sentence]*

    ---

    ### ❗ Correções & Melhorias
    (Include AT MOST 6 of the student's most useful, DISTINCT genuine mistakes.
    Deduplicate — never repeat the same correction. Skip transcription noise. If
    no clear genuine learner errors are present, write "Not observed".)
    * **Erro:** "[Error]"
      **Correção:** "[Correction]"
      **Explicação:** [Explanation]

    ---

    ### 🧩 Padrão de Erros Comuns
    * **[Pattern Name]:** [Description].

    ---

    ### 📝 Lição de Casa / Prática
    1. [Task 1]
    2. [Task 2]

    ---

    ### 🔁 Revisão da Aula Anterior
    [Not observed | Description]

    ---

    ### 🚀 Plano para a Próxima Aula
    [Goals for next time]
  `
  const rawResponse = await generateAIContent(prompt, PRIMARY_MODEL, 'application/json')
  const response = rawResponse ? restoreStudent(rawResponse, studentInfo.name, { asJson: true }) : rawResponse
  const parsed = extractAndParseJSON<LessonAnalysisParsed>(response)

  return {
    ...parsed,
    summary_pt: finalizeLessonSummary(parsed?.summary_pt || '', studentInfo, 'pt'),
    summary_en: finalizeLessonSummary(parsed?.summary_en || '', studentInfo, 'en'),
    homework: normalizeHomeworkValue(parsed?.homework),
    due_date: normalizeDueDate(parsed?.due_date),
    skill_scores: normalizeSkillScores(parsed?.skill_scores),
  }
}

function pcmToBase64Wav(pcmBase64: string): string {
  const pcmBuffer = Buffer.from(pcmBase64, 'base64')
  
  // WAV Header for 16-bit, 24kHz, 1 channel PCM
  const sampleRate = 24000
  const numChannels = 1
  const bitsPerSample = 16
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8)
  const blockAlign = numChannels * (bitsPerSample / 8)
  const dataSize = pcmBuffer.length
  const chunkSize = 36 + dataSize
  
  const header = Buffer.alloc(44)
  // RIFF chunk descriptor
  header.write('RIFF', 0)
  header.writeUInt32LE(chunkSize, 4)
  header.write('WAVE', 8)
  // fmt sub-chunk
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16) // Subchunk1Size (16 for PCM)
  header.writeUInt16LE(1, 20) // AudioFormat (1 for PCM)
  header.writeUInt16LE(numChannels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(byteRate, 28)
  header.writeUInt16LE(blockAlign, 32)
  header.writeUInt16LE(bitsPerSample, 34)
  // data sub-chunk
  header.write('data', 36)
  header.writeUInt32LE(dataSize, 40)
  
  const wavBuffer = Buffer.concat([header, pcmBuffer])
  return wavBuffer.toString('base64')
}

async function callAudioModelOnce(modelName: string, text: string): Promise<string> {
  const genAI = getGenAI()
  const response = await withDeadline(modelName, AUDIO_GENERATION_TIMEOUT_MS, (abortSignal) =>
    genAI.models.generateContent({
      model: modelName,
      contents: [{ role: 'user', parts: [{ text }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: AUDIO_VOICE } } },
        abortSignal,
      },
    })
  )
  const part = response.candidates?.[0]?.content?.parts?.find((candidatePart) => candidatePart.inlineData)

  if (part?.inlineData?.data) {
    console.log(`Audio generated successfully with ${modelName}. Converting PCM to WAV...`)
    return pcmToBase64Wav(part.inlineData.data)
  }

  throw new Error('No audio data in response')
}

export async function generateAIAudio(text: string, modelName: string = AUDIO_MODEL): Promise<string | null> {
  console.log(`--- Starting generateAIAudio with ${modelName} ---`)
  try {
    // Same gate + 429 backoff as text generation (TTS shares the project quota).
    return await runGeminiCall(modelName, () => callAudioModelOnce(modelName, text))
  } catch (error: unknown) {
    console.error(`Error with ${modelName}:`, error instanceof Error ? error.message : error)

    // Step down through the TTS fallback chain: primary → newer flash → pro.
    if (modelName === AUDIO_MODEL) {
      console.log(`Retrying audio with fallback: ${AUDIO_FALLBACK}`)
      return generateAIAudio(text, AUDIO_FALLBACK)
    }
    if (modelName === AUDIO_FALLBACK) {
      console.log(`Retrying audio with stable fallback: ${AUDIO_STABLE_FALLBACK}`)
      return generateAIAudio(text, AUDIO_STABLE_FALLBACK)
    }

    return null
  } finally {
    console.log(`--- Finished generateAIAudio (${modelName}) ---`)
  }
}

/**
 * Robustly extracts and parses JSON from an AI response string.
 * Handles markdown fences, extra text, and basic malformed JSON.
 */
export function extractAndParseJSON<T = unknown>(text: string): T {
  let content = text.trim()
  
  // 1. Remove markdown fences if present
  if (content.startsWith('```')) {
    content = content.replace(/^```(json)?/, '').replace(/```$/, '').trim()
  }

  try {
    return JSON.parse(content) as T
  } catch (e) {
    // 2. If standard parse fails, try to find the first '{' and last '}'
    const start = content.indexOf('{')
    const end = content.lastIndexOf('}')
    
    if (start !== -1 && end !== -1 && end > start) {
      const jsonBlock = content.substring(start, end + 1)
      try {
        return JSON.parse(jsonBlock) as T
      } catch (innerError) {
        console.error('Failed to parse extracted JSON block:', innerError)
        // 3. Last ditch: return null or throw to be handled by caller
        throw new Error('Could not parse JSON from AI response')
      }
    }
    
    throw e
  }
}

