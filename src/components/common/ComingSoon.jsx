import Link from 'next/link';

import { Container } from '@/components/common/Container';
import { PageHeader } from '@/components/common/PageHeader';
import { buttonVariants } from '@/components/ui/button-variants';

export function ComingSoon({ title, description, reason, alternatives }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Container className="-mt-8 pb-20">
        <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-line sm:p-10">
          <p className="text-lg font-bold text-navy">Not available yet</p>
          <p className="mt-2 max-w-2xl leading-relaxed text-ink/75">{reason}</p>
          <p className="mt-6 text-sm font-bold text-navy">Meanwhile, you can</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {alternatives.map((item) => (
              <Link key={item.href} href={item.href} className={buttonVariants({ variant: 'outline' })}>
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </Container>
    </>
  );
}
