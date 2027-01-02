import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// A state (paid, pending, overdue) carries a dot, so it is not told by colour alone.
const dot = "before:mr-1.5 before:h-1.5 before:w-1.5 before:shrink-0 before:rounded-full before:content-['']"

const badgeVariants = cva(
  "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-blue-600/10 bg-blue-50 text-blue-700",
        secondary: "border-slate-200 bg-slate-100 text-slate-700",
        destructive: `border-red-600/15 bg-red-50 text-red-800 before:bg-red-500 ${dot}`,
        success: `border-emerald-600/15 bg-emerald-50 text-emerald-800 before:bg-emerald-500 ${dot}`,
        warning: `border-amber-600/20 bg-amber-50 text-amber-800 before:bg-amber-500 ${dot}`,
        outline: "border-slate-300 text-slate-700",
      },
    },
    defaultVariants: { variant: "default" },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
