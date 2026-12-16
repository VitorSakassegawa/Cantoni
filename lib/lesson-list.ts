import type { TimelineAula } from '@/lib/dashboard-types'
import { isAwaitingCompletion } from './lesson-reschedule.ts'
import { extractVisibleLessonNotes, hasTranscript } from './lesson-notes.ts'

/**
 * What the lesson lists send to the browser. A class transcript has tens of
 * thousands of characters and each AI summary a few thousand, so neither travels
 * with the list: the dialogs load them when opened (lib/actions/lesson-texts.ts).
 * It also keeps the transcript and the teacher-only notes out of the student's page.
 */
export function toLessonListItem<T extends TimelineAula>(lesson: T): T {
  return {
    ...lesson,
    class_notes: extractVisibleLessonNotes(lesson.class_notes),
    has_transcript: hasTranscript(lesson.class_notes),
    ai_summary_pt: null,
    ai_summary_en: null,
    has_summary: Boolean(lesson.ai_summary_pt || lesson.ai_summary_en),
    awaiting_completion: isAwaitingCompletion(lesson),
  }
}
