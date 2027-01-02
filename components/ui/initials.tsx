import { cn } from '@/lib/utils'

const TINTS = [
  'bg-blue-100 text-blue-800',
  'bg-sky-100 text-sky-800',
  'bg-indigo-100 text-indigo-800',
  'bg-violet-100 text-violet-800',
]

/** Round mark with a person's initials. The tint is stable for a given name. */
export function Initials({ name, className }: { name?: string | null; className?: string }) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  const letters =
    `${parts[0]?.[0] ?? ''}${parts.length > 1 ? parts[parts.length - 1][0] : ''}`.toUpperCase() || '?'

  let hash = 0
  for (const char of name ?? '') hash = (hash * 31 + char.charCodeAt(0)) >>> 0

  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
        TINTS[hash % TINTS.length],
        className
      )}
    >
      {letters}
    </span>
  )
}
