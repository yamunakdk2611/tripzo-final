const encode = (value: string | number) => encodeURIComponent(String(value));

export const endpoints = {
  airports: 'airports',
  flights: {
    search: 'flights/search',
    booking: 'bookings',
    bookingByReference: (reference: string) => `bookings/${encode(reference)}`,
    demoPayment: (reference: string) => `bookings/${encode(reference)}/demo-payment`,
  },
  hotels: {
    list: 'hotels',
    bySlugOrId: (slugOrId: string | number) => `hotels/${encode(slugOrId)}`,
    availability: (hotelId: string | number) => `hotels/${encode(hotelId)}/availability`,
    reservations: 'hotels/reservations',
    reservation: (reference: string) => `hotels/reservations/${encode(reference)}`,
    cancelReservation: (reference: string) =>
      `hotels/reservations/${encode(reference)}/cancel`,
  },
  taxi: {
    routes: 'taxis/routes',
    bookings: 'taxis/bookings',
    booking: (reference: string) => `taxis/bookings/${encode(reference)}`,
    cancelBooking: (reference: string) => `taxis/bookings/${encode(reference)}/cancel`,
  },
  customer: {
    login: 'customer/login',
    register: 'customer/register',
    logout: 'customer/logout',
    profile: 'customer/me',
    bookings: 'customer/bookings',
  },
  admin: {
    login: 'admin/login',
    logout: 'admin/logout',
    dashboard: 'admin/dashboard',
    profile: 'admin/settings/profile',
    password: 'admin/settings/password',
    hotel: (id: string | number) => `admin/hotels/${encodeURIComponent(id)}`,
    hotelContent: (id: string | number) =>
      `admin/hotels/${encodeURIComponent(id)}/content`,
  },
} as const;
