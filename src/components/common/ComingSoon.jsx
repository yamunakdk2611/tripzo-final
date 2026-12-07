import Link from 'next/link';

import { Container } from '@/components/common/Container';
import { PageHeader } from '@/components/common/PageHeader';
import { buttonVariants } from '@/components/ui/button-variants';

export function ComingSoon({ title, description, reason, alternatives }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Container className="-mt-8 pb-20">
        <div className="rounded-3xl bg-white p-8 shadow-[0_20px_50px_-30px_rgba(1,36,56,0.5)] ring-1 ring-[#BED6E9] sm:p-10">
          <p className="text-lg font-extrabold text-[#12326B]">Not available yet</p>
          <p className="mt-2 max-w-2xl leading-relaxed text-[#020522]/75">{reason}</p>
          <p className="mt-6 text-sm font-bold text-[#12326B]">Meanwhile, you can</p>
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
