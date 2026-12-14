/** Support ticket vocabulary shared by the API (which validates against it) and the support screens. */

export const SUPPORT_CATEGORIES = {
  customer: {
    booking_problem: 'Problem with a booking',
    payment_problem: 'Payment or receipt',
    refund: 'Refund or cancellation',
    change_request: 'Change a booking (date, time or traveller)',
    driver_behaviour: 'Driver behaviour',
    safety: 'Safety concern',
    lost_item: 'Lost item',
    service_quality: 'Hotel, bus or ride service quality',
    account: 'My account',
    other: 'Something else',
  },
  driver: {
    incorrect_pickup: 'Incorrect pickup location',
    customer_no_show: 'Customer didn’t show up',
    vehicle_problem: 'Vehicle problem',
    route_issue: 'Route issue',
    safety: 'Safety issue',
    payment_problem: 'Fare or cash payment problem',
    account: 'My driver account',
    other: 'Something else',
  },
  provider: {
    booking_problem: 'Problem with a booking',
    payment_problem: 'Payments and refunds',
    listing: 'My buses, hotels or rooms',
    account: 'My provider account',
    other: 'Something else',
  },
};

export const TICKET_STATUSES = {
  open: 'Open',
  in_progress: 'In progress',
  awaiting_user: 'Waiting for your reply',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'];

/** Problems that are urgent by nature start at high priority. */
export const HIGH_PRIORITY_CATEGORIES = new Set(['safety', 'driver_behaviour']);

export function categoryLabel(category) {
  for (const group of Object.values(SUPPORT_CATEGORIES)) {
    if (group[category]) return group[category];
  }
  return String(category || '').replace(/_/g, ' ');
}
