'use client';

import { Button as ButtonPrimitive } from '@base-ui/react/button';
import { LoaderCircle } from 'lucide-react';
import type { ComponentProps } from 'react';
import type { VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

import { buttonVariants } from './button-variants';

type ButtonProps = Omit<ComponentProps<typeof ButtonPrimitive>, 'className' | 'disabled'> &
  VariantProps<typeof buttonVariants> & {
    className?: string;
    disabled?: boolean;
    loading?: boolean;
  };

export function Button({
  className,
  variant = 'default',
  size = 'default',
  loading = false,
  disabled = false,
  children,
  ...props
}: ButtonProps) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </ButtonPrimitive>
  );
}
