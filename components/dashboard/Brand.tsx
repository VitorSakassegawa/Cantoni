import Image from 'next/image'
import { cn } from '@/lib/utils'

export const BRAND_TAGLINE = 'Learning Management System'

/** The full logo (symbol and name), white on the brand navy. */
export function BrandLogo({ className, onNavy = false }: { className?: string; onNavy?: boolean }) {
  return (
    <Image
      src="/logo-cantoni.svg"
      alt="Cantoni English School"
      width={880}
      height={1024}
      unoptimized
      priority
      className={cn('h-auto object-contain', onNavy ? 'invert' : 'dark:invert', className)}
    />
  )
}

/** Only the symbol, cropped from the same file: at bar size the name in the logo is unreadable. */
export function BrandSymbol({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn('block h-[33px] w-11 shrink-0 overflow-hidden', className)}>
      <Image
        src="/logo-cantoni.svg"
        alt=""
        width={880}
        height={1024}
        unoptimized
        priority
        className="h-auto w-full max-w-none dark:invert"
      />
    </span>
  )
}
