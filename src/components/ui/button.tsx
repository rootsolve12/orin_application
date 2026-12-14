import type { VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { Children, type ComponentProps } from 'react'
import { SwapText } from '@/components/motion/SwapText'
import { cn } from '@/lib/utils'
import { buttonVariants } from './button-variants'

export function Button({
  className,
  variant,
  size,
  asChild = false,
  children,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : 'button'
  // Plain-text labels swap with a slide when they change (Save to Saving…), unless the button wraps a link.
  const content = asChild ? children : Children.map(children, (c) => (typeof c === 'string' && c.trim() ? <SwapText>{c}</SwapText> : c))
  return (
    <Comp className={cn(buttonVariants({ variant, size }), className)} {...props}>
      {content}
    </Comp>
  )
}
