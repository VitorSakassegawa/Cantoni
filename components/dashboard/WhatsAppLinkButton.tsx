'use client'

import { MessageCircle } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function WhatsAppLinkButton({
  href,
  label,
  className,
}: {
  href: string | null
  label: string
  className?: string
}) {
  if (!href) {
    return null
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      className={cn(
        buttonVariants({ variant: 'outline' }),
        'h-9 px-3',
        className
      )}
    >
      <MessageCircle className="h-4 w-4" aria-hidden="true" />
      {label}
    </a>
  )
}
