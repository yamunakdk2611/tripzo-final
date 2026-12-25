import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-bold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-leaf/25 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-navy text-white hover:bg-navy-soft',
        accent: 'bg-leaf text-white hover:bg-leaf-strong',
        outline: 'border border-line bg-white text-navy hover:bg-mist',
        ghost: 'text-navy hover:bg-navy/10',
        light: 'bg-white text-navy hover:bg-mist',
        danger: 'bg-white text-navy ring-2 ring-inset ring-navy hover:bg-mist',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 px-3.5 text-[length:var(--tz-button-sm-text,13px)]',
        lg: 'h-13 px-7 text-base',
        icon: 'size-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);
