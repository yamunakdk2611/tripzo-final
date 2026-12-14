'use client';

import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

type WithClassName<T> = Omit<T, 'className'> & { className?: string };

export function Tabs({ className, ...props }: WithClassName<ComponentProps<typeof TabsPrimitive.Root>>) {
  return <TabsPrimitive.Root data-slot="tabs" className={cn('w-full', className)} {...props} />;
}

export function TabsList({ className, ...props }: WithClassName<ComponentProps<typeof TabsPrimitive.List>>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn('flex gap-1 overflow-x-auto rounded-2xl bg-[#E8F4FD] p-1', className)}
      {...props}
    />
  );
}

export function TabsTrigger({ className, ...props }: WithClassName<ComponentProps<typeof TabsPrimitive.Tab>>) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        'flex min-h-10 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold text-[#012438]/70 outline-none transition sm:flex-none sm:px-4',
        'hover:text-[#012438] focus-visible:ring-4 focus-visible:ring-[#0193E8]/25',
        'data-[active]:bg-white data-[active]:text-[#012438] data-[active]:shadow-[0_4px_14px_-6px_rgba(1,36,56,0.45)]',
        '[&_svg]:size-4 [&_svg]:shrink-0',
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({ className, ...props }: WithClassName<ComponentProps<typeof TabsPrimitive.Panel>>) {
  return <TabsPrimitive.Panel data-slot="tabs-content" className={cn('outline-none', className)} {...props} />;
}
