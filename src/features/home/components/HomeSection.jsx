import { Container } from '@/components/common/Container';
import { SectionHeading } from '@/components/common/SectionHeading';
import { cn } from '@/lib/utils';

/** One homepage section: spacing, a labelled heading, then its content. */
export function HomeSection({ id, eyebrow, title, description, action, className, children }) {
  return (
    <Container as="section" aria-labelledby={id} className={cn('reveal pt-12 sm:pt-14', className)}>
      <SectionHeading eyebrow={eyebrow} title={<span id={id}>{title}</span>} description={description} action={action} />
      {children}
    </Container>
  );
}
