# Tripzo

Tripzo is a single Next.js App Router application for searching stored Nepal flight schedules, booking buses and jeeps, reserving hotels, booking taxis, planning trips with an AI planner, and managing travel bookings.

## Run locally

Requirements: Node.js 20.9+ and a MySQL-compatible database (the default database name is `tripzo`).

1. Copy `.env.example` to `.env.local` and edit the local copy (PowerShell: `Copy-Item .env.example .env.local`).
2. Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, and a private `ADMIN_JWT_SECRET` of at least 32 characters. For TiDB Cloud, use the endpoint host, port `4000`, the complete TiDB username, and `DB_SSL=true`. Remote connections require TLS 1.2+ with certificate verification enabled; Node.js uses its trusted root certificates, which include TiDB Cloud's ISRG Root X1 CA. For local MySQL, set the local host/port/user explicitly and use `DB_SSL=false`. For the trip planner, also set `ANTHROPIC_API_KEY` (see **AI trip planner**).
3. Run `npm run db:migrate`, then `npm run admin:create` (see below).
4. Install and start the application:

```powershell
npm install
npm run dev
```

The site and API are served from `http://localhost:3000`. For production, run `npm run build` and `npm start`. Before pushing, run `npm run lint`, `npm run typecheck` (generates route types, then runs `tsc`) and `npm run build`.

## Page banners and uploaded images

Manage page-specific banners at **Admin → Banners**. Migrations `011_page_banners.sql` and `012_page_banner_starters.sql` create the banner table and editable starter banners for the home, flights, buses, airport taxi, hotels and trip planner pages. The current schema allows one banner per page key.

Uploaded banner images are stored outside `public/` under `storage/uploads/banners` and served from `/api/media/banners/...`; the database stores their paths, not their binary data. Production deployments must provide writable, persistent storage for this directory and share it between app instances. Local container filesystems are not persistent or shared automatically.

## Database and admin commands

These read `.env.local` (Node's `--env-file`), so create it first. For Vercel, add the same database variables (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `DB_SSL`) in the project environment settings; do not add a `NEXT_PUBLIC_` prefix or commit the password.

| Command | Purpose |
|---|---|
| `npm run db:check` | Test the MySQL-compatible database connection |
| `npm run db:migrate` | Create the core tables, then add the booking, admin, hotel, taxi, bus, destination, trip-plan and page-banner tables/columns (idempotent; safe to re-run) |
| `npm run admin:create` | Create the first administrator from `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ chars). Remove `ADMIN_PASSWORD` afterwards |
| `npm run admin:reset-password` | Set a new password for the active admin `ADMIN_EMAIL` |
| `npm run admin:change-email` | Change the active admin `ADMIN_EMAIL` to `ADMIN_NEW_EMAIL` |
| `npm run flights:import -- file.csv [--apply]` | Import airline/CAAN flight schedules from a CSV (dry run unless `--apply`; see below) |

`migrations/003_core_schema.sql` creates the core tables (`users`, `airports`, `airlines`, `flight_schedules`, `fares`, `flight_offers`, `bookings`, `passengers`, `demo_payments`) when they are missing. If an older, incompatible table with one of the names Tripzo uses is **empty**, `db:migrate` renames it to `legacy_<name>` before creating the new one. It stops without changing anything if such a table holds rows, or if the `legacy_` name is already taken. It never drops or truncates data.

A new database has no flights, hotels, taxi routes or taxi vehicle types. Add them in the admin panel (a taxi route needs its four map points and at least one active vehicle type before it can be booked); Tripzo has no sample inventory.

`migrations/006_bus_details.sql` adds `bus_route_stops` (the stops along a bus route), and `db:migrate` adds `bus_operators.luggage_policy`/`cancellation_policy`, `buses.vehicle_category` (`bus` or `jeep`) and `bus_bookings.boarding_point`/`dropping_point`. All are nullable or defaulted; existing rows are unchanged.

`migrations/007_destinations.sql` adds `destinations` (the “Popular destinations” cards on the homepage) and inserts eight starter rows (Kathmandu, Pokhara, Chitwan, Lumbini, Everest region, Annapurna, Mustang, Nagarkot) with `INSERT IGNORE`, so a row edited or deactivated in admin is never overwritten. The starter text is reference content, not booking data. Each summary states only what its `source_url` page says (UNESCO World Heritage Centre, Nepal Tourism Board or NTNC), and the card links that page. `best_time` is left empty; the homepage links the Nepal Tourism Board climate page instead. Re-check permits and fees with the Department of Immigration before relying on them, because they change. Each destination can be linked to an airport code, a hotel city and a bus destination city, and the homepage offers flights, stays or buses for it only while matching active inventory exists. Manage them under **Site content → Destinations**.

Migration `008_flight_booking` (in `scripts/migrate.js`) adds nullable columns only; existing rows are unchanged:

| Table | Columns |
|---|---|
| `airlines` | `logo_url` (https:// or `/images/…` path) |
| `flight_schedules` | `source_url`, `source_checked_on` (where the timetable came from and when it was checked) |
| `fares` | `checked_baggage_kg`, `cabin_baggage_kg` (override the schedule's baggage), `cancellation_policy`, `booking_conditions` |
| `bookings` | `itinerary_number` (unique), `confirmed_at` |
| `passengers` | `document_country`, `document_expiry` (passport issuing country and expiry) |

Migration `009_trip_plans` (`migrations/009_trip_plans.sql`) adds the `trip_plans` table for saved AI trip plans: owner (`user_id`, deleted with the account), a random 24-character `public_id` used in URLs, title, origin, destination, start and end dates, day count, travellers, budget, currency, the estimated total, the preferences and itinerary as JSON, the model and generation time, and timestamps. It creates the table only if it is missing and changes no existing table.

`migrations/004_site_content.sql` adds `testimonials` (the review sections on the home and taxi pages) and `newsletter_subscribers` (the “Let’s keep in touch” form in the footer). Both are managed under **Site content** in the admin panel. A testimonial shows only when it is published.

## Architecture

```
Browser → Next.js App Router /api/* → server handlers and services → MySQL
```

- `src/app/` contains the public, account, booking, and admin pages plus the API Route Handler.
- `src/components/` contains reusable UI and layout components; Tailwind CSS 4, the shadcn/ui configuration, Lucide, Sonner, and the Manrope font are configured.
- `src/lib/db.ts` owns the server-only `mysql2` pool and preserves MySQL `DATE` values as `YYYY-MM-DD`.
- `src/lib/auth.ts`, `src/lib/server/session.ts` and the API handlers keep session tokens in HttpOnly, SameSite cookies. Admin and customer authorization re-checks role and account state in MySQL. Cross-site state-changing requests are rejected, and repeated failed logins are rate-limited.
- `src/services/` contains client API services and the migrated server-side domain handlers/models. Queries and booking/payment logic run only on the server.
- `migrations/` holds the SQL migrations that `db:migrate` applies; it records each one in `schema_migrations`.
- `scripts/` holds the database and admin CLI commands listed above.
- The site uses navy, green and white on a pale mint background, with azure and gold as small accents. Every shade is a named theme colour (`navy`, `leaf`, `azure`, `haze`, `mist`, …) defined in `globals.css`; use those instead of hex values. Main pages open with `PageHero`, and bundled photos with their licence credits live in `src/lib/photo-credits.js`. The public site also uses a type scale one step smaller than Tailwind's default; the admin panel keeps the default.
- Page photos live in `public/images/{home,flights,stays,taxi,buses,destinations}/`. Replace a file with a full-size original under the same name to sharpen it.
- The homepage hero (`home/everest.jpg`), the bus page hero (`buses/malekhu.jpg`) and the eight destination photos are from Wikimedia Commons under CC BY / CC BY-SA licences. Their credits are shown next to each photo; the hero credits are in `src/lib/photo-credits.js` and the destination credits in the `destinations` table. Keep a credit with any of these photos wherever it is used.

## Existing capabilities

- Flight booking (`/flights`), see **Flights** below.
- Hotel listing/details/availability/reservations (`/stays`; the old `/hotels` URL redirects there) and taxi routes/bookings, using database records.
- Customer login/registration and booking history.
- Server-guarded admin dashboard and management for flights, fares, airlines, airports, hotels, hotel content/rooms, reservations, taxi, users, payments, audit logs, and settings.
- Bus and jeep booking (`/buses`): search by city pair, date, passengers and vehicle type; seat plan with booked/reserved seats; boarding and dropping points from the route's stops; passenger details; review; eSewa/Khalti sandbox payment; printable ticket. Searching is open to everyone, but booking and viewing a ticket require a customer account, and a ticket is only visible to the account that booked it. Unpaid bookings hold their seats for 30 minutes. Admins manage operators, vehicles, routes, route stops, departures and bus bookings under **Buses** in the admin panel. A new database has no bus inventory, so `/buses` says so until departures are added.
- Homepage: one search box with Flights, Buses & Jeeps, Taxi and Hotels tabs (each uses the same API and booking flow as its own page), destinations from `GET /api/destinations`, and routes with upcoming bookable departures from `GET /api/popular-routes`. The popular routes, featured hotels and testimonials sections are hidden while there is no matching data.
- AI trip planner (`/planner`), see **AI trip planner** below. Without `ANTHROPIC_API_KEY` the page says the planner is unavailable and never shows invented results.
- Flight search uses only Tripzo's stored schedules/fares; external Duffel/test offers are not part of the migrated app. Demo payments do not charge money and do not issue airline tickets.

Configure local MySQL credentials before using database-backed routes; never commit `.env.local`.

## AI trip planner

`/planner` turns a description such as “I want to visit Manang for 5 days from Kathmandu with a budget of NPR 25,000” (plus optional fields: start, destination, days, start date, travellers, budget and currency, travel style, interests, transport) into a day-by-day plan: activities, routes, travel times, transport options, stays, meals, a budget and total, permits, restrictions and tips.

- **Provider:** Claude (Anthropic) through the official `@anthropic-ai/sdk`, called only from the server (`src/services/server/services/aiPlanner.js`). Model `claude-opus-5-5` by default, with structured JSON output checked against a schema.
- **Environment (server only, never `NEXT_PUBLIC_`):** `ANTHROPIC_API_KEY` (required; without it the planner shows as unavailable) and `ANTHROPIC_PLANNER_MODEL` (optional override). Create a key in the Claude Console.
- **Grounding:** before the AI call, Tripzo looks up its own hotels, bus routes, published flight fares and taxi transfers for the trip and gives them to the model. Only items the server offered stay linked as **Bookable on Tripzo**; any other hotel id or reference the model returns is removed. Every AI price, time and permit is labelled as an estimate, and the total is added up on the server.
- **Access:** planning is open to visitors (5 plans per 15 minutes per address, 60 per hour for all visitors together) and signed-in customers (20 per hour). Limits are kept in memory per server process. Saving, editing and deleting plans require a customer account; a plan is visible only to its owner (up to 50 plans per account).
- **Errors:** when the AI service is down, busy or misconfigured the API returns 503 and the page offers **Try again**; an incomplete reply returns 502; a request outside Nepal or without enough detail returns 422 with a question.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/planner/status` | Public | Whether the planner is configured, provider and model |
| `POST /api/planner/generate` | Public (rate-limited) | Generate a plan from the request and preferences |
| `GET /api/planner/plans` | Customer | List the customer's saved plans |
| `POST /api/planner/plans` | Customer | Save a generated plan |
| `GET /api/planner/plans/:id` | Owner | Saved plan plus current Tripzo inventory |
| `PUT /api/planner/plans/:id` | Owner | Save edits (title, dates, days, stays, meals, budget, tips) |
| `DELETE /api/planner/plans/:id` | Owner | Delete a plan |

Saved plans open at `/planner/<id>` and are listed on the account page and below the planner.

## Flights

Customers can choose Any Time or enter a local departure time. API callers send a manual time as `departureTime=HH:MM` to `GET /api/flights/search`; `seatsNeeded` optionally sets the seated-party size (1–9, default 1). Timed searches include bookable flights within `FLIGHT_SEARCH_WINDOW_MINUTES` (default 120 minutes), ordered by absolute time difference with earlier flights first for ties. Any Time results use departure-time order. Set `FLIGHT_SEARCH_WINDOW_MINUTES` in the server environment to change the window.

**Search** (`GET /api/flights/search?from&to&date[&cabinClass]`) is open to everyone: one way or round trip, within Nepal or international, adults, children (2–11) and infants (under 2, on a lap; at most one per adult; at most 9 seated travellers). Results come only from `flight_schedules` and `fares`: flights that run on that weekday within the schedule's validity, that haven't left yet (each airport's time zone), with airline and logo, times local to each airport, duration, operating days, validity, data source, baggage, cancellation rules and every fare shown per cabin. The cabin filter offers only cabins that have fares.

**Fare status** decides what can be booked:

| `fare_status` | Shown as | Bookable |
|---|---|---|
| `published` (amount > 0, valid currency, inside its validity) | Verified fare; `source_verified_at` is set when an admin publishes it | Yes |
| `unverified` | Estimated fare | No |
| `expired`, or outside `valid_from`–`valid_until` | Hidden | No |

Customer search includes only flights with a valid published fare and remaining configured seats. Unverified fares remain visible as estimates only when the flight also has a published fare. Seat counts are Tripzo's own demo allocation (`seat_capacity`), not live airline availability.

**Booking flow:** search → select flight and fare (then the return flight in the same cabin, leaving after the outbound lands) → `/flights/checkout` (passengers → review) → sign in → `POST /api/bookings` → `/flights/booking/REF` (pay) → itinerary. Passengers need a full name, date of birth matching their type on the travel date, nationality, and an ID for domestic adults; international flights need a passport number, issuing country and an expiry after the last flight. The server re-checks everything inside one transaction that locks the schedules, so two travellers can't take the last seat, a repeated `Idempotency-Key` returns the first booking, and an unverified or expired fare is refused (409). Unpaid bookings hold their places for 30 minutes.

**Ownership:** `POST /api/bookings`, `GET /api/bookings/:reference` and every flight or bus payment route need the customer session that made the booking; anyone else gets 404. Admins can cancel an unpaid booking but can't confirm one: only a verified payment confirms it, and confirmation sets `confirmed_at` and an itinerary number (`ITN-` + 10 characters). The itinerary is printable, and says it is a Tripzo demo itinerary, not an airline e-ticket or PNR; no airline seat is reserved.

**Admin:** **Flights** holds schedules (airline, route, local times, first date, last date, operating days, status, aircraft, baggage, seats Tripzo may sell, data source, source URL, date checked) and has no price. **Fares** holds the prices: cabin, fare name, adult fare, currency, source, status, validity, baggage, refundable, cancellation policy and conditions. Add airline logos under **Airlines**.

Leave the schedule's end date empty to keep its recurrence active until it is cancelled. The CSV importer also accepts a blank `valid_until` field for a no-expiry schedule.

**Schedule import:** `npm run flights:import -- schedules.csv` checks a CSV and prints what it would do; add `--apply` to write it in one transaction (all rows or none). Start from `scripts/flight-schedules.template.csv`. Columns: `airline_iata, flight_number, from_iata, to_iata, departure_time, arrival_time, arrival_day_offset, valid_from, valid_until, operating_days, aircraft, status, data_source, source_url, checked_on`. Times are local `HH:MM`, dates `YYYY-MM-DD`, `operating_days` is `Daily` or day names such as `Mon Wed Fri`; `arrival_day_offset` is 0–2 for overnight arrivals. Airlines and airports must already exist and be active. A row with the same airline, flight number, route and `valid_from` updates the existing schedule. The import never creates or changes fares: a schedule is not a price, so fares come only from an admin or a verified source. CAAN publishes live flight-status boards, not a downloadable timetable, so no schedule data ships with Tripzo.

## Flight payments (eSewa and Khalti sandboxes)

Flight bookings are paid through the **test environments** of eSewa ePay v2 and Khalti KPG-2. The gateway URLs are fixed to the sandboxes in `src/services/server/services/paymentGateways.js`, because Tripzo is a booking simulation and must never move real money.

| Variable | Purpose |
|---|---|
| `ESEWA_PRODUCT_CODE`, `ESEWA_SECRET_KEY` | eSewa test merchant (`EPAYTEST` and the test secret key from eSewa's developer docs). Blank = eSewa hidden. |
| `KHALTI_SECRET_KEY` | The "live secret key" of a merchant account on https://test-admin.khalti.com. Blank = Khalti hidden. |
| `APP_URL` | Public address the gateways send travellers back to. Blank = the address of the request (fine locally). Set it in production. |

Flow (the booking page uses the shared `/api/payments/flight/:reference/{start,verify,demo}` routes; the older `/api/bookings/:reference/...` routes below behave the same, and both are owner-only): `POST /api/bookings/:reference/payment` (`{ provider }`) returns a signed eSewa form or a Khalti payment URL and stores the attempt in `demo_payments` as `PENDING` (`provider` = `esewa`/`khalti`, `transaction_reference` = eSewa transaction UUID or Khalti `pidx`). When the traveller comes back, the booking page calls `POST /api/bookings/:reference/payment/verify`; the server asks the gateway's status API (eSewa transaction status / Khalti lookup), checks the amount, and only then marks the payment `SUCCESS` and the booking `CONFIRMED`. Cancelled or failed attempts are marked `FAILED` and can be retried. `GET /api/payments/methods` lists the configured gateways. If none is configured, or the fare is not in NPR, the booking page offers the old demo payment instead.

Test logins: eSewa `9711111111`–`9711111114`, password `Nepal@123`, token `123456`; Khalti `9800000000`–`9800000005`, MPIN `1111`, OTP `987654`. The eSewa sandbox login has a reCAPTCHA.
