import { useState, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** An image that eases in from a soft blur once it has loaded, so the page doesn't pop. */
export function FadeImage({ className, onLoad, alt = '', ...props }: ComponentProps<'img'>) {
  const [loaded, setLoaded] = useState(false)
  return (
    <img
      alt={alt}
      {...props}
      onLoad={(e) => {
        setLoaded(true)
        onLoad?.(e)
      }}
      className={cn('bg-surface-muted transition-[filter,opacity] duration-300', loaded ? 'opacity-100 blur-0' : 'opacity-0 blur-md', className)}
    />
  )
}
