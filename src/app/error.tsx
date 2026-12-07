'use client';

import { Button } from '@/components/ui/button';

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center px-6">
      <h1 className="text-3xl font-extrabold tracking-tight text-[#12326B]">Something went wrong</h1>
      <p className="mt-3 text-[#020522]/70">
        The page failed to load. Try again — if it keeps happening, check that the Tripzo API is
        running.
      </p>
      <Button className="mt-8" onClick={() => reset()}>
        Try again
      </Button>
    </main>
  );
}
