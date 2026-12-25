import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button-variants';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-start justify-center px-6">
      <p className="text-sm font-bold text-leaf-strong">404</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-navy">
        This page isn’t on the map
      </h1>
      <p className="mt-3 text-ink/70">
        The link may be old or mistyped. Head back to the start and search again.
      </p>
      <Link href="/" className={`${buttonVariants({ variant: 'default' })} mt-8`}>
        Back to Tripzo
      </Link>
    </main>
  );
}
