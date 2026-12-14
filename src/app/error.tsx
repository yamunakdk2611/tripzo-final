'use client';

import { Button } from '@/components/ui/button';

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-[#012438]">Something went wrong</h1>
      <p className="mt-3 text-[#17202A]/70">
        The page failed to load. Try again, or come back in a few minutes if it keeps happening.
      </p>
      <Button className="mt-8" onClick={() => reset()}>
        Try again
      </Button>
    </main>
  );
}
