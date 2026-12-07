import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-bold transition-colors outline-none focus-visible:ring-4 focus-visible:ring-[#1F5FBF]/25 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-[#12326B] text-white hover:bg-[#044777]',
        accent: 'bg-[#F47C52] text-white hover:bg-[#E4562F]',
        outline: 'border border-[#BED6E9] bg-white text-[#12326B] hover:bg-[#EEF4F9]',
        ghost: 'text-[#12326B] hover:bg-[#12326B]/10',
        light: 'bg-white text-[#12326B] hover:bg-[#EEF4F9]',
        danger: 'bg-red-600 text-white hover:bg-red-700',
      },
      size: {
        default: 'h-11 px-5',
        sm: 'h-9 px-3.5 text-[13px]',
        lg: 'h-13 px-7 text-base',
        icon: 'size-10',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);
