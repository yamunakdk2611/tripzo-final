import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-bold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-[#0193E8]/25 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-[#012438] text-white hover:bg-[#023A5C]',
        accent: 'bg-[#0193E8] text-white hover:bg-[#0179C0]',
        outline: 'border border-[#E2E8F0] bg-white text-[#012438] hover:bg-[#E8F4FD]',
        ghost: 'text-[#012438] hover:bg-[#012438]/10',
        light: 'bg-white text-[#012438] hover:bg-[#E8F4FD]',
        danger: 'bg-red-600 text-white hover:bg-red-700',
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
