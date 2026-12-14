Claude Code Instructions — Tripzo Next.js

1. Mission
   Work on the existing Tripzo repository in place. First inspect the actual project, then repair and complete its architecture and application flow. Do not blindly recreate the project or replace working functionality.

The repository is intended to be a single Next.js App Router application using:

- Next.js 16 App Router
- TypeScript
- React
- Tailwind CSS 4
- shadcn/ui
- Lucide React
- Sonner toast notifications
- MySQL through mysql2
- Existing SQL migrations and database records
  Follow the versions and conventions already installed in package.json and the lockfile. Do not upgrade dependencies without a concrete compatibility reason.

2. Critical repository inspection
   Before editing:
1. Inspect the root, package.json, README.md, components.json, tsconfig.json, next.config.mjs, .env.example, migrations, and all application source files.
1. Check whether src/, scripts/, and the files referenced by package scripts actually exist.
1. Inspect the current route tree, API handlers, database pool, authentication/session code, services, schemas, and UI.
1. Run or review npm run typecheck, npm run lint, npm run db:check, and npm run build when the environment and database allow it. Record exact failures.
1. If source files are missing from the working repository, do not fabricate them from build output or guess their intended implementation. Tell the user which source files are missing and recover them from the original working project/backup before doing a full migration.
1. Do not treat .next/ or node_modules/ as source code. They are generated/dependency folders.
1. Architecture — use native Next.js, no separate frontend/backend folders
   Do NOT create a frontend/ + backend/ monorepo structure for this Next.js application. Do NOT introduce an Express server unless the user explicitly changes the architecture.

Use the standard App Router structure:
src/
app/
(public)/
page.tsx
flights/page.tsx
hotels/page.tsx
taxi/page.tsx
buses/page.tsx
planner/page.tsx
login/page.tsx
register/page.tsx
account/
bookings/page.tsx
booking/
page.tsx
confirmation/[bookingId]/page.tsx
admin/
page.tsx
flights/page.tsx
fares/page.tsx
hotels/page.tsx
taxi/page.tsx
users/page.tsx
bookings/page.tsx
api/
auth/
flights/
hotels/
taxi/
bookings/
admin/
layout.tsx
globals.css
components/
ui/ # shadcn/ui components
layout/ # header, footer, navigation, shell
common/ # reusable application UI
lib/
db.ts # server-only MySQL pool
auth.ts # server-side session/auth helpers
utils.ts
validations/ # Zod schemas
services/ # server-side domain/business services
models/ # database query/repository functions, if useful
hooks/ # reusable client hooks
types/
config/
scripts/
migrations/
public/
This is a guiding structure, not a requirement to create every folder. Keep the repository simpler when a folder is unnecessary. Do not duplicate files or create layers that add no value. 4. Request and data flow
Follow this flow for database-backed operations:

Page/UI → client API helper (when browser interaction is needed) → src/app/api/.../route.ts → server service → database query/model → MySQL → JSON response → UI

For Server Components, a page may call a server-side service directly when appropriate; do not make an unnecessary HTTP request to the application's own API.

Responsibilities:

- page.tsx: route entry and page composition. Keep it small.
- components/: UI and interaction only. No SQL or credentials.
- app/api/\*\*/route.ts: HTTP boundary; parse request, validate input, authenticate/authorize, call service, return correct status and JSON.
- services/: business logic and workflows.
- models/ or focused database modules: parameterized SQL and persistence.
- lib/db.ts: server-only connection pool and database configuration.
- lib/auth.ts: secure session helpers and authorization.
- services/\*.client.ts or a clearly named client API module: browser-side fetch calls only; never import server-only database modules into client components.
  Do not create Express-style controllers/ and routes/ folders. Next.js Route Handlers in app/api/\*\*/route.ts are the API routes. Keep the API handler thin; business logic belongs in server services.

5. Database and environment

- MySQL is the data source of truth.
- Use the existing tripzo database and existing core schema.
- Read secrets only from server environment variables.
- Never expose DB credentials, admin secrets, or private tokens through NEXT*PUBLIC*\*.
- Keep .env.local local and ignored by Git.
- Keep .env.example safe, with blank or placeholder secrets.
- Use mysql2/promise and a shared connection pool.
- Use parameterized SQL. Never concatenate user input into SQL.
- Preserve MySQL date values where the application expects YYYY-MM-DD.
- Handle pool errors and database unavailability clearly.
- Do not add mock records, hardcoded schedules, fake hotel/taxi inventory, or pretend database success.
- Do not replace real DB results with fallback demo data.
- Do not alter the existing core schema casually.
- Migrations must be additive, reviewed, and safe to run repeatedly where the existing migration approach requires idempotency.
- Inspect migration files before running them. Do not drop or truncate existing user data.
- If a database operation cannot be verified, state that it was not verified.
  Environment variables expected by the repository include:
  DB_HOST=localhost
  DB_PORT=3306
  DB_USER=root
  DB_PASSWORD=
  DB_NAME=tripzo
  ADMIN_JWT_SECRET=
  ADMIN_NAME=
  ADMIN_EMAIL=
  ADMIN_PASSWORD=
  ADMIN_NEW_EMAIL=
  Use the exact variables required by the current code. Do not assume localhost works on a hosted deployment. For deployment, DB_HOST must be the provider's reachable database hostname and its network/firewall must permit the application.

6. Authentication and security

- Keep authentication and authorization on the server.
- Use HttpOnly, Secure-in-production, SameSite cookies for sessions as appropriate to the existing implementation.
- Never trust a role supplied by the client.
- Re-check user/admin role and account status on protected server endpoints.
- Validate all incoming request bodies, query parameters, and route parameters with the project's Zod conventions.
- Apply appropriate CSRF/origin protections to cookie-authenticated state-changing requests.
- Use password hashing already established in the project; never store plaintext passwords.
- Do not log passwords, cookies, tokens, or full sensitive connection strings.
- Avoid leaking internal SQL errors to users; log safe diagnostics server-side.
- Do not commit or include .env.local, env.local, credentials, or production secrets in a ZIP.

7. Existing Tripzo features — preserve and connect
   Inspect and preserve existing implementations for:

- Home and travel navigation
- Database-backed domestic Nepal flight search
- Passenger information and booking
- Idempotent booking creation
- Simulated payment records
- Booking confirmation and ticket summary
- Hotel listings, details, availability, and reservations
- Taxi routes and bookings
- Customer registration/login and booking history
- Admin dashboard and existing management pages
- Admin flight, fare, airline, airport, hotel, room/content, reservation, taxi, user, payment, audit-log, and settings functions
  Important product constraints:
- Flight inventory and fares must come from the existing database.
- The application is a booking simulation, not real airline ticketing.
- Simulated payments must not charge real money.
- Do not claim that a simulated ticket is an airline-issued ticket.
- Bus inventory and AI itinerary features must remain clearly unavailable unless real data and a configured provider exist. Do not invent buses, operators, routes, or AI results.
- Do not reintroduce Duffel, Amadeus, or external test flight offers unless explicitly requested by the user.

8. UI, Tailwind, shadcn, and toast

- Use the installed Tailwind CSS 4 setup and its current PostCSS/Vite-independent Next.js configuration. Do not add a Tailwind v3 config unless the current project specifically requires it.
- Follow components.json aliases and place shadcn components in src/components/ui.
- Use shadcn components where appropriate; avoid duplicate custom versions without reason.
- Use Lucide icons consistently.
- Use Sonner. Mount <Toaster /> once in the root layout.
- Use toast notifications for meaningful user actions and errors; do not show duplicate or noisy toasts.
- Keep the Tripzo visual identity:
  - Navy #12326B
  - Blue #1F5FBF
  - Background #F4F8FD
  - Accent #F47C52
  - Manrope and Plus Jakarta Sans where already configured
- Ensure responsive behavior, accessible labels, keyboard focus, loading states, empty states, and error states.
- Use Server Components by default. Add "use client" only when browser state, events, or client-only libraries require it.
- Keep imports valid and use the project's @/\* alias.

9. Coding rules

- Make focused, incremental changes.
- Preserve existing working logic and design unless the task calls for changing it.
- Avoid giant files, duplicate API clients, duplicate database pools, and needless abstractions.
- Use strict TypeScript; avoid any unless unavoidable and documented.
- Use clear names and consistent formatting.
- Remove unused imports and dead code only after confirming they are unused.
- Do not delete files simply because they appear unfamiliar. Trace imports and functionality first.
- Do not modify generated .next/ or node_modules/ files.
- Do not create a second copy of the application in a new folder.
- Do not claim that a feature works until it has been tested.

10. Required workflow for every substantial task
1. State the current implementation and the exact files involved.
1. Identify the actual root cause before changing code.
1. Make the smallest complete change that fixes the issue.
1. Check all related imports, route paths, service calls, types, and environment variables.
1. Run typecheck and lint.
1. Run a production build when feasible.
1. Test the relevant API/UI/database flow when credentials and database access are available.
1. Report changed files, commands run, results, and any remaining blockers.
1. Completion criteria
   The task is complete only when:

- The expected Next.js routes load.
- UI calls the correct Route Handlers/services.
- Route Handlers validate and authorize requests.
- Services use the actual MySQL database.
- Existing data and migrations are preserved.
- Authentication and admin permissions are enforced.
- Booking/payment simulation is consistent and safe.
- Loading, error, empty, and success states are handled.
- npm run typecheck, npm run lint, and npm run build pass, or exact environment-related blockers are reported.
- No credentials or private environment files are included in the deliverable.
  Always prioritize correctness, existing project behavior, and the user's requested scope over unnecessary restructuring.
