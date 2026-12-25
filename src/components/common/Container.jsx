import { cn } from '@/lib/utils';

export function Container({ className, as: Tag = 'div', ...props }) {
  return <Tag className={cn('mx-auto w-full max-w-[88rem] px-4 sm:px-6', className)} {...props} />;
}
