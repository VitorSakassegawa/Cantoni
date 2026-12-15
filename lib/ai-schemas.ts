import { z } from 'zod'

/**
 * Shapes of the JSON the AI is asked to return.
 *
 * A model can return valid JSON with the wrong shape (a string where a list
 * was asked, a number as text, an extra wrapper). These schemas keep what is
 * usable and drop the rest, so a bad field never reaches the database or the
 * screen as-is. They are lenient on purpose: one bad vocabulary entry should
 * not cost the teacher the whole lesson summary.
 */

const optionalText = z
  .union([z.string(), z.number()])
  .transform((value) => String(value))
  .nullable()
  .optional()
  .catch(null)

const vocabularyEntry = z.object({
  word: z.string().trim().min(1).max(200),
  translation: z.string().trim().min(1).max(400),
  example: z.string().trim().max(600).optional().catch(undefined),
})

/** Keeps the valid entries of a list and silently drops the malformed ones. */
function lenientList<T extends z.ZodType>(item: T, max: number) {
  return z
    .array(z.unknown())
    .catch([])
    .transform((items) => {
      const valid: Array<z.infer<T>> = []
      for (const entry of items) {
        const result = item.safeParse(entry)
        if (result.success) valid.push(result.data)
        if (valid.length >= max) break
      }
      return valid
    })
}

const skillScore = z
  .union([z.number(), z.string().trim().min(1).transform(Number)])
  .refine((value) => Number.isFinite(value))
  .nullable()
  .optional()
  .catch(null)

export const lessonAnalysisSchema = z.object({
  summary_en: optionalText,
  summary_pt: optionalText,
  vocabulary: lenientList(vocabularyEntry, 60),
  homework: optionalText,
  due_date: optionalText,
  skill_scores: z
    .object({
      speaking: skillScore,
      listening: skillScore,
      reading: skillScore,
      writing: skillScore,
    })
    .nullable()
    .optional()
    .catch(null),
})

export type LessonAnalysisParsed = z.infer<typeof lessonAnalysisSchema>

/** `{ titulo, questoes }` — each question is validated by the activity rules afterwards. */
export const activityDraftSchema = z.object({
  titulo: z.string().optional().catch(undefined),
  questoes: z.array(z.unknown()).catch([]),
})

/** `{ text, questions }` — each question is validated by the placement rules afterwards. */
export const placementQuestionsSchema = z.object({
  text: z.string().nullable().optional().catch(null),
  questions: z.array(z.unknown()).catch([]),
})

const shortStrings = z
  .array(z.unknown())
  .catch([])
  .transform((items) =>
    items.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 4)
  )

export const placementInsightsSchema = z.object({
  strengths: shortStrings,
  gaps: shortStrings,
  firstLessonsFocus: shortStrings,
})

/**
 * Validates an already-parsed AI payload. Throws a short, user-safe error when
 * the payload is not even an object of the expected kind.
 */
export function parseAIPayload<T extends z.ZodType>(schema: T, payload: unknown, label: string): z.infer<T> {
  const result = schema.safeParse(payload)
  if (!result.success) {
    throw new Error(`A IA devolveu ${label} em um formato inesperado. Tente novamente.`)
  }
  return result.data
}
