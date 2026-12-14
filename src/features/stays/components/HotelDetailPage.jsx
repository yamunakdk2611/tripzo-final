'use client';

import { BedDouble, MapPin, Star, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { Container } from '@/components/common/Container';
import { Field, Input, Select } from '@/components/common/form';
import { Modal } from '@/components/common/Modal';
import { RemoteImage } from '@/components/common/RemoteImage';
import { EmptyState, ErrorState, LoadingState, RequestErrorState } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { useCustomer } from '@/features/account/components/CustomerProvider';
import { GuestForm } from '@/features/stays/components/GuestForm';
import { staysService } from '@/features/stays/services/stays';
import { useRequest } from '@/hooks/useRequest';
import { addDays, formatMoney, pluralize, todayInNepal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { errorMessage } from '@/services/api';

function HotelDetailContent({ slug }) {
  const router = useRouter();
  const params = useSearchParams();
  const { customer } = useCustomer();
  const today = todayInNepal();

  const [checkIn, setCheckIn] = useState(params.get('checkIn') || today);
  const [checkOut, setCheckOut] = useState(params.get('checkOut') || addDays(today, 1));
  const [guests, setGuests] = useState(Number(params.get('guests')) || 2);
  const [rooms, setRooms] = useState(1);
  const [photo, setPhoto] = useState(0);
  const [chosen, setChosen] = useState(null);

  const hotelRequest = useRequest(() => staysService.hotel(slug), [slug]);
  const hotel = hotelRequest.data;
  const datesValid = checkIn >= today && checkOut > checkIn;

  const availability = useRequest(
    () => staysService.availability(hotel.id, { checkIn, checkOut, guests, rooms }),
    [hotel?.id, checkIn, checkOut, guests, rooms],
    { enabled: Boolean(hotel) && datesValid },
  );

  if (hotelRequest.loading) return <Container className="py-10"><LoadingState rows={3} /></Container>;
  if (hotelRequest.error) {
    return (
      <Container className="py-10">
        <RequestErrorState
          error={hotelRequest.error}
          onRetry={hotelRequest.reload}
          notFoundTitle="This hotel isn’t available"
          notFoundDescription="It may have been removed or the link is out of date."
          notFoundAction={<Link href="/stays" className={buttonVariants({ variant: 'default' })}>Browse stays</Link>}
        />
      </Container>
    );
  }

  const images = hotel.images?.length ? hotel.images : hotel.imageUrl ? [{ id: 'main', imageUrl: hotel.imageUrl, altText: hotel.name }] : [];
  const current = images[photo] || images[0];
  const rating = hotel.rating ? Number(hotel.rating) : null;

  return (
    <>
      <section className="bg-[#012438] pb-10 pt-8 text-white">
        <Container>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[#C3DCEB]">
            <MapPin className="size-4" aria-hidden="true" />
            {[hotel.address, hotel.city].filter(Boolean).join(', ')}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{hotel.name}</h1>
          <p className="mt-2 flex items-center gap-3 text-sm font-semibold text-[#C3DCEB]">
            {hotel.starRating ? <span>{hotel.starRating}-star hotel</span> : null}
            {rating ? (
              <span className="inline-flex items-center gap-1 text-white">
                <Star className="size-4 fill-tz-accent text-tz-accent" aria-hidden="true" /> {rating.toFixed(1)} guest rating
              </span>
            ) : null}
          </p>
        </Container>
      </section>

      <Container className="grid gap-10 py-10 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-10">
          <div>
            <RemoteImage src={current?.imageUrl} alt={current?.altText || hotel.name} className="aspect-[16/9] w-full rounded-3xl" />
            {images.length > 1 ? (
              <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
                {images.map((image, index) => (
                  <li key={image.id}>
                    <button
                      type="button"
                      onClick={() => setPhoto(index)}
                      aria-label={`Show photo ${index + 1}`}
                      aria-current={index === photo}
                      className={cn('block overflow-hidden rounded-xl ring-2 transition', index === photo ? 'ring-tz-accent' : 'ring-transparent opacity-80 hover:opacity-100')}
                    >
                      <RemoteImage src={image.imageUrl} alt="" className="h-16 w-24" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          {hotel.description ? (
            <section>
              <h2 className="text-xl font-extrabold text-[#012438]">About this stay</h2>
              <p className="mt-3 max-w-2xl whitespace-pre-line leading-relaxed text-[#17202A]/80">{hotel.description}</p>
            </section>
          ) : null}

          {hotel.amenities?.length ? (
            <section>
              <h2 className="text-xl font-extrabold text-[#012438]">Facilities</h2>
              <ul className="mt-3 flex flex-wrap gap-2">
                {hotel.amenities.map((amenity) => (
                  <li key={amenity.id} className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-[#012438] ring-1 ring-[#E2E8F0]">
                    {amenity.name}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {hotel.nearbyPlaces?.length ? (
            <section>
              <h2 className="text-xl font-extrabold text-[#012438]">Nearby</h2>
              <ul className="mt-3 divide-y divide-[#E2E8F0] rounded-2xl bg-white ring-1 ring-[#E2E8F0]">
                {hotel.nearbyPlaces.map((place) => (
                  <li key={place.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                    <span className="font-bold text-[#012438]">
                      {place.name}
                      {place.category ? <span className="ml-2 font-medium text-[#17202A]/55">{place.category}</span> : null}
                    </span>
                    <span className="shrink-0 text-[#17202A]/65">
                      {place.distanceKm != null ? `${Number(place.distanceKm)} km` : ''}
                      {place.estimatedMinutes != null ? ` · ${place.estimatedMinutes} min` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-3xl bg-white p-5 shadow-[0_24px_60px_-34px_rgba(1,36,56,0.6)] ring-1 ring-[#E2E8F0] sm:p-6">
            <h2 className="text-lg font-extrabold text-[#012438]">Choose your dates</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Field label="Check-in">
                <Input
                  type="date"
                  min={today}
                  value={checkIn}
                  onChange={(event) => {
                    setCheckIn(event.target.value);
                    if (event.target.value && checkOut <= event.target.value) setCheckOut(addDays(event.target.value, 1));
                  }}
                />
              </Field>
              <Field label="Check-out">
                <Input type="date" min={addDays(checkIn || today, 1)} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
              </Field>
              <Field label="Guests">
                <Select value={guests} onChange={(event) => setGuests(Number(event.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 8, 10].map((count) => (
                    <option key={count} value={count}>{count}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Rooms">
                <Select value={rooms} onChange={(event) => setRooms(Number(event.target.value))}>
                  {[1, 2, 3, 4].map((count) => (
                    <option key={count} value={count}>{count}</option>
                  ))}
                </Select>
              </Field>
            </div>
            {!datesValid ? <p role="alert" className="mt-3 text-sm font-semibold text-red-600">Check-in must be today or later, and check-out after check-in.</p> : null}
          </div>

          <div className="mt-5 space-y-4">
            {datesValid && availability.loading ? <LoadingState rows={2} /> : null}
            {availability.error ? <ErrorState message={errorMessage(availability.error)} onRetry={availability.reload} /> : null}
            {datesValid && availability.data?.length === 0 ? (
              <EmptyState icon={BedDouble} title="No rooms free" description="Nothing is available for these dates and guests. Try different dates, fewer guests or more rooms." />
            ) : null}
            {datesValid
              ? (availability.data || []).map((room) => (
                  <article key={room.id} className="rounded-3xl bg-white p-5 ring-1 ring-[#E2E8F0]">
                    <h3 className="font-extrabold text-[#012438]">{room.roomName}</h3>
                    <p className="mt-0.5 text-sm font-semibold text-[#17202A]/60">
                      {room.roomType}
                      {room.bedType ? ` · ${room.bedType}` : ''}
                    </p>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-[#17202A]/70">
                      <Users className="size-4 text-[#0193E8]" aria-hidden="true" /> Sleeps {room.capacity} · {room.availableRooms} left
                    </p>
                    {room.description ? <p className="mt-2 text-sm leading-relaxed text-[#17202A]/70">{room.description}</p> : null}
                    <div className="mt-4 flex items-end justify-between gap-3">
                      <div>
                        <p className="text-xl font-extrabold text-[#012438]">{formatMoney(room.totalPrice, room.currency)}</p>
                        <p className="text-xs font-semibold text-[#17202A]/60">
                          {formatMoney(room.pricePerNight, room.currency)} × {pluralize(room.nights, 'night')}
                          {rooms > 1 ? ` × ${rooms} rooms` : ''}
                        </p>
                      </div>
                      <Button variant="accent" onClick={() => setChosen(room)}>
                        Reserve
                      </Button>
                    </div>
                  </article>
                ))
              : null}
          </div>
        </aside>
      </Container>

      <Modal open={Boolean(chosen)} onClose={() => setChosen(null)} title="Guest details" description="We’ll hold the room under this name.">
        {chosen ? (
          <GuestForm
            hotel={hotel}
            room={chosen}
            stay={{ checkIn, checkOut, guests, rooms }}
            customer={customer}
            onReserved={(reference) => router.push(`/stays/booking/${reference}`)}
          />
        ) : null}
      </Modal>
    </>
  );
}

export default function HotelDetailPage({ slug }) {
  return (
    <Suspense fallback={<Container className="py-10"><LoadingState /></Container>}>
      <HotelDetailContent slug={slug} />
    </Suspense>
  );
}
