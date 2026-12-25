import { Container } from '@/components/common/Container';
import { PageHero } from '@/components/common/PageHero';
import { WhyTripzo } from '@/components/common/WhyTripzo';
import { Testimonials } from '@/features/content/components/Testimonials';
import { FeaturedDestinations } from '@/features/home/components/FeaturedDestinations';
import { FeaturedHotels } from '@/features/home/components/FeaturedHotels';
import { HomeSearch } from '@/features/home/components/HomeSearch';
import { HomeSection } from '@/features/home/components/HomeSection';
import { PopularRoutes } from '@/features/home/components/PopularRoutes';
import { TripServices } from '@/features/home/components/TripServices';
import { PageBanner } from '@/features/content/components/PageBanner';
import { PHOTOS } from '@/lib/photo-credits';

const OFFICIAL_LINKS = [
  {
    href: 'https://ntb.gov.np/',
    title: 'Nepal Tourism Board',
    text: 'Nepal’s national tourism organisation.',
  },
  {
    href: 'https://caanepal.gov.np/',
    title: 'Civil Aviation Authority of Nepal',
    text: 'Airports and civil aviation in Nepal.',
  },
  {
    href: 'https://immigration.gov.np/',
    title: 'Department of Immigration',
    text: 'Visas and entry rules for visitors.',
  },
];

export default function HomePage() {
  return (
    <>
      <PageHero
        photo={PHOTOS.homeHero}
        eyebrow="Travel across Nepal"
        title="Discover Nepal, one booking at a time"
        description="Search domestic flights, bus and jeep seats, airport taxis and hotel rooms listed on Tripzo, and keep every booking in one account."
        note="Online payments run in the eSewa and Khalti test environments, so no real money moves."
      >
        <div id="book" className="scroll-mt-20">
          <HomeSearch />
        </div>
      </PageHero>

      <HomeSection
        id="services-title"
        title="Everything for the trip"
        description="Three ways to get around and somewhere to stay, all under one account.">
        <TripServices />
      </HomeSection>

      <PopularRoutes />

      <WhyTripzo />

      <FeaturedDestinations />
      <FeaturedHotels />

      {/* <HomeSection
        id="info-title"
        eyebrow="Before you go"
        title="Official travel information"
        description="Check visas, permits and flight notices with official sources. Tripzo isn’t affiliated with these organisations."
      >
        <ul className="mt-8 grid gap-4 md:grid-cols-3">
          {OFFICIAL_LINKS.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex h-full items-start justify-between gap-3 rounded-2xl bg-white p-5 ring-1 ring-line transition hover:ring-leaf"
              >
                <span>
                  <span className="block font-bold text-navy group-hover:underline">{link.title}</span>
                  <span className="mt-1 block text-sm text-ink/65">{link.text}</span>
                  <span className="mt-2 block text-xs font-semibold text-leaf">{new URL(link.href).hostname}</span>
                </span>
                <ExternalLink className="mt-0.5 size-4 shrink-0 text-leaf" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </HomeSection> */}

      <Container>
        <Testimonials
          hideWhenEmpty
          title="What travellers say"
          description="Reviews from people who booked with Tripzo."
        />
      </Container>

      <PageBanner pageKey="home" />
    </>
  );
}
