# Tripzo

Tripzo is a single Next.js App Router application for searching stored Nepal flight schedules, reserving hotels, booking taxis, and managing travel bookings.

## Run locally

Requirements: Node.js 20.9+ and the existing MySQL `tripzo` database/schema.

1. Copy `.env.example` to `.env.local` and edit the local copy (PowerShell: `Copy-Item .env.example .env.local`).
2. Set `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and a private `ADMIN_JWT_SECRET` of at least 32 characters.
3. Install and start the application:

```powershell
npm install
npm run dev
```

The site and API are served from `http://localhost:3000`. For production, run `npm run build` and `npm start`.

## Database and admin commands

These read `.env.local` (Node's `--env-file`), so create it first.

| Command | Purpose |
|---|---|
| `npm run db:check` | Test the MySQL connection |
| `npm run db:migrate` | Add the booking, admin, hotel and taxi tables/columns on top of the existing base schema (idempotent) |
| `npm run admin:create` | Create the first administrator from `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (12+ chars). Remove `ADMIN_PASSWORD` afterwards |
| `npm run admin:reset-password` | Set a new password for the active admin `ADMIN_EMAIL` |
| `npm run admin:change-email` | Change the active admin `ADMIN_EMAIL` to `ADMIN_NEW_EMAIL` |

The core tables (`users`, `airports`, `airlines`, `flight_schedules`, `fares`, `bookings`, `passengers`, `demo_payments`, `flight_offers`) are not created by any file in this repository; `db:migrate` expects them to exist.

## Architecture

```
Browser → Next.js App Router /api/* → server handlers and services → MySQL
```

- `src/app/` contains the public, account, booking, and admin pages plus the API Route Handler.
- `src/components/` contains reusable UI and layout components; Tailwind CSS 4, the shadcn/ui configuration, Lucide, Sonner, and the Manrope font are configured.
- `src/lib/db.ts` owns the server-only `mysql2` pool and preserves MySQL `DATE` values as `YYYY-MM-DD`.
- `src/lib/auth.ts` and the API handlers keep session tokens in HttpOnly, SameSite cookies. Admin and customer authorization re-checks role and account state in MySQL.
- `src/services/` contains client API services and the migrated server-side domain handlers/models. Queries and booking/payment logic run only on the server.
- Additive SQL migrations from the original backend are retained under `migrations/`; they do not replace the existing base schema.
- `scripts/` holds the database and admin CLI commands listed above.

## Existing capabilities

- Database-backed airport and flight search, passenger details, idempotent booking creation, ticket summary, and simulated payment.
- Hotel listing/details/availability/reservations and taxi routes/bookings, using database records.
- Customer login/registration and booking history.
- Server-guarded admin dashboard and management for flights, fares, airlines, airports, hotels, hotel content/rooms, reservations, taxi, users, payments, audit logs, and settings.
- Bus search and AI itinerary generation remain unavailable: the original project has no bus inventory/operator or configured AI/content provider. These pages do not invent results.
- Flight search uses only Tripzo's stored schedules/fares; external Duffel/test offers are not part of the migrated app. Demo payments do not charge money and do not issue airline tickets.

Configure local MySQL credentials before using database-backed routes; never commit `.env.local`.
