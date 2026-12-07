import { Container } from '@/components/common/Container';

/** Navy band that opens every inner page. `children` sits inside it (search forms etc.). */
export function PageHeader({ title, description, children }) {
  return (
    <section className="bg-[linear-gradient(160deg,#12326B_0%,#044777_100%)] pb-14 pt-10 text-white sm:pt-14">
      <Container>
        <h1 className="max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        {description ? <p className="mt-3 max-w-2xl text-base text-[#BED6E9] sm:text-lg">{description}</p> : null}
        {children ? <div className="mt-8">{children}</div> : null}
      </Container>
    </section>
  );
}
