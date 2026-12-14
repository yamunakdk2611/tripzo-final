import { SectionHeading } from '@/components/common/SectionHeading';
import { cn } from '@/lib/utils';

export function HowItWorks({ title = 'How it works', description, steps, className }) {
  return (
    <section className={cn('py-16 sm:py-20', className)}>
      <SectionHeading title={title} description={description} align="center" />
      <ol className={cn('mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2', steps.length === 3 ? 'lg:grid-cols-3' : 'lg:grid-cols-4')}>
        {steps.map(({ icon: Icon, title: stepTitle, text }, index) => (
          <li key={stepTitle} className="flex flex-col items-center text-center">
            <span className="relative flex size-16 items-center justify-center rounded-2xl bg-white text-[#0193E8] shadow-[0_14px_34px_-20px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0]">
              <Icon className="size-7" aria-hidden="true" />
              <span className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-tz-accent text-xs font-extrabold text-white">
                {index + 1}
              </span>
            </span>
            <h3 className="mt-5 text-base font-extrabold text-[#012438]">{stepTitle}</h3>
            <p className="mt-1.5 max-w-60 text-sm leading-relaxed text-[#17202A]/65">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
