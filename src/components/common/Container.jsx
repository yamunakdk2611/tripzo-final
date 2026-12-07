import { cn } from '@/lib/utils';

export function Container({ className, as: Tag = 'div', ...props }) {
  return <Tag className={cn('mx-auto w-full max-w-6xl px-4 sm:px-6', className)} {...props} />;
}
