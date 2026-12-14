import { cva } from 'class-variance-authority'

// Atlas buttons: 36px default, 6px radius, 13.5px medium label.
export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] border border-transparent text-[13.5px] font-medium leading-none transition-colors focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_var(--ring)] disabled:pointer-events-none disabled:opacity-45 active:translate-y-px [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(20,19,31,.2)] hover:bg-primary-hover',
        secondary: 'border-border-strong bg-surface text-foreground shadow-[0_1px_2px_rgba(20,19,31,.05)] hover:bg-surface-muted',
        ghost: 'text-text-2 hover:bg-surface-muted hover:text-foreground',
        soft: 'bg-primary-soft text-primary-text hover:bg-primary-soft-2',
        danger: 'bg-danger text-white hover:brightness-110',
        'danger-outline': 'border-danger/35 bg-surface text-danger hover:bg-danger-soft',
        link: 'h-auto border-0 px-0 text-primary-text underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-[30px] px-2.5 text-[12.5px] pointer-coarse:relative pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 pointer-coarse:after:content-[""]',
        md: 'h-9 px-3.5',
        lg: 'h-11 rounded-lg px-5 text-[15px]',
        icon: 'size-9 pointer-coarse:relative pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 pointer-coarse:after:content-[""]',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)
