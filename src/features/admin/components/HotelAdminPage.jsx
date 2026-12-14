'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';

import { ErrorState, LoadingState } from '@/components/common/states';
import { HotelContentEditor } from '@/features/admin/components/HotelContentEditor';
import { ResourceManager } from '@/features/admin/components/ResourceManager';
import { roomsResource } from '@/features/admin/config/resources';
import { adminService } from '@/features/admin/services/admin';
import { useRequest } from '@/hooks/useRequest';
import { errorMessage } from '@/services/api';

export default function HotelAdminPage({ hotelId }) {
  const hotel = useRequest(() => adminService.hotel(hotelId), [hotelId]);
  const rooms = useMemo(() => roomsResource(hotelId), [hotelId]);

  return (
    <div className="space-y-10">
      <div>
        <Link href="/admin/hotels" className="-my-2 inline-flex items-center gap-1.5 py-2 text-sm font-bold text-[#0193E8] hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" /> All hotels
        </Link>
        {hotel.loading ? <LoadingState rows={1} className="mt-4" /> : null}
        {hotel.error ? <ErrorState className="mt-4" message={errorMessage(hotel.error)} onRetry={hotel.reload} /> : null}
        {hotel.data ? (
          <>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#012438]">{hotel.data.name}</h1>
            <p className="mt-1 text-sm text-[#17202A]/65">{hotel.data.city}</p>
          </>
        ) : null}
      </div>

      {hotel.data ? (
        <>
          <ResourceManager config={rooms} headingLevel="h2" />
          <HotelContentEditor hotelId={hotelId} />
        </>
      ) : null}
    </div>
  );
}
