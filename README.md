# BookInn Mobile + Backend (Zero-paid-service setup)

BookInn is an accommodation marketplace for apartments, hotels, hostels and guest houses. This repository contains the Expo React Native + TypeScript app, an Express API and Supabase database migrations.

## Budget-first architecture

- **Mobile:** Expo SDK 58, React Native 0.88, TypeScript 6.
- **API:** Node.js 22.13+, Express 5, Zod validation, JWT access/refresh sessions.
- **Database:** Supabase Free Postgres, deployed through Supabase CLI migrations.
- **Images:** Supabase Storage Free bucket (`bookinn-media`), uploaded through the authenticated Express API.
- **Maps:** OpenStreetMap tiles + Leaflet and public Nominatim search, with strict rate limiting and attribution. No Google Maps key is required.
- **Email codes:** Development console mode. Codes print in the backend terminal; no email provider is enabled.
- **Payments and automatic payouts:** Disabled until a provider is selected and the business approves transaction fees. The Paystack adapter is retained but `PAYMENT_MODE=disabled` by default.
- **Notifications:** In-app notifications use the database. Remote push is disabled by default.

The mobile app calls Express; it never connects directly to PostgreSQL and never contains the database password or service-role key.

## Important: create a separate BookInn Supabase project

Create a new project named `BookInn` in [Supabase Dashboard](https://supabase.com/dashboard). Do not link this project folder to OTMA Streetlight Portal. BookInn's SQL creates its own `public.users`, `properties`, `room_types`, `bookings`, payment and host tables.

The Supabase Free plan has usage limits and projects can pause after inactivity. Review the current [Supabase pricing page](https://supabase.com/pricing) before launch.

## Project layout

```text
BookInn-Mobile-Expo/
├── App.tsx
├── app.config.js
├── .env.example                     # Expo public config only
├── src/
│   ├── screens/                     # Guest, host and platform-admin UI
│   ├── components/OpenStreetMapView.tsx
│   ├── services/api.ts              # Typed Express API client
│   └── services/push.ts             # Disabled by default
├── backend/
│   ├── .env.example                 # Server secrets; copy to backend/.env
│   ├── db/migrations/                # Standalone PostgreSQL workflow only
│   ├── src/routes/                  # Express API routes
│   ├── src/services/                # Auth, maps, storage, payment adapter
│   └── tests/
├── supabase/
│   ├── config.toml
│   └── migrations/                  # Supabase CLI migration files
└── docs/
    ├── SUPABASE_SETUP.md
    ├── FREE_SERVICES_SETUP.md
    ├── API_REFERENCE.md
    ├── DATA_MODEL.md
    ├── WEBSITE_HOST_APPLICATIONS.md
    └── PRODUCTION_CHECKLIST.md
```

## Push the database tables to Supabase from the terminal

This follows the migration workflow used for the OTMA Streetlight Portal. Run the commands from the **project root** (the folder containing `supabase/`), not the `backend` folder.

1. Create a new BookInn project on Supabase Free.
2. Open the project root in VS Code.
3. Sign in to the CLI:

```powershell
npx supabase@latest login
```

4. Link the project (replace the reference with the value in your Supabase dashboard URL):

```powershell
npx supabase@latest link --project-ref YOUR_PROJECT_REF
```

5. Preview the migration before changing the hosted database:

```powershell
npx supabase@latest migration list --remote
npx supabase@latest db push --dry-run --remote
```

6. If the target is definitely your new BookInn project and the preview shows the expected BookInn initial migration, push it:

```powershell
npx supabase@latest db push --remote
```

7. Verify migration history:

```powershell
npx supabase@latest migration list --remote
```

Full Windows instructions, Table Editor verification, Session Pooler configuration, and safe migration troubleshooting are in [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md).

**Do not run `supabase db reset` on the hosted database. Do not run `npm run db:migrate` against this Supabase project.** The first is destructive; the second is the separate standalone PostgreSQL migrator. Use `supabase db push --remote` for Supabase migration history.

## Start the Express API with Supabase Postgres

After the schema is pushed, open a terminal in `backend`:

```powershell
Copy-Item .env.example .env
npm install
```

Configure `backend/.env` with:

- Supabase **Session Pooler** connection string as `DATABASE_URL`.
- `DATABASE_SSL=true`.
- Project URL and server-only legacy `service_role` key for Storage.
- Three unique JWT/token secrets.
- `ADMIN_NAME`, `ADMIN_EMAIL` and a private `ADMIN_PASSWORD`.
- A 64-character hex `PAYOUT_ENCRYPTION_KEY`.
- Keep `PAYMENT_MODE=disabled`, `EMAIL_MODE=console` and `PUSH_NOTIFICATIONS_ENABLED=false` for the zero-paid-service setup.

Create the first BookInn admin and start the API:

```powershell
npm run db:admin
npm run dev
```

Check:

```powershell
Invoke-RestMethod http://localhost:4000/api/v1/health
```

For Supabase, **do not run** `npm run db:migrate`; that script is for a separate standalone PostgreSQL database. Supabase's migration history is `supabase_migrations.schema_migrations`.

## Connect Expo Go on a phone

From the project root:

```powershell
Copy-Item .env.example .env
ipconfig
```

Set the computer's Wi-Fi IPv4 address in `.env`:

```dotenv
EXPO_PUBLIC_BACKEND_MODE=api
EXPO_PUBLIC_API_URL=http://YOUR_PC_LAN_IP:4000/api/v1
EXPO_PUBLIC_ENABLE_PUSH=false
```

Run:

```powershell
npm install
npx expo install --fix
npx expo-doctor
npm run typecheck
npx expo start --lan
```

Keep the backend terminal open. Your PC and phone must be on the same Wi-Fi. The app URL must use the PC LAN address, not `localhost`.

## What works without paid services

- Guest/host/admin authentication through BookInn's Express API (with development email codes printed in the terminal).
- Host applications and admin approval workflow.
- Properties and room types, including room prices, annual/nightly pricing, occupancy, inventory, amenities and room-specific images.
- Supabase Storage uploads.
- Search, map pins and user-triggered location search via OSM/Nominatim.
- Booking holds, date/inventory checks, in-app notifications, reviews, message records and dashboard analytics.
- Host MoMo payout details can be saved encrypted, but actual transfers are disabled.

What is intentionally unavailable in this configuration:

- No live card or Mobile Money collection, automatic refunds or host payouts.
- No email delivery; verification/reset codes only appear in the backend console during development.
- No remote push notifications.
- No public hosting for the Express API. During development it runs on your PC, so the PC must remain on and reachable on the same LAN as the test phone.

See [`docs/FREE_SERVICES_SETUP.md`](docs/FREE_SERVICES_SETUP.md) for the limits and trade-offs.

## Key business rules

- Prices and balances are GHS.
- Each property can contain many bookable room/unit types. Each type has its own photos, amenities, price, `night` or `year` period, capacity and quantity available.
- Server-side transactions—not client inventory counts—control availability.
- Annual pricing currently requires at least 365 days and bills complete 365-day periods, rounded up. Confirm this business rule before launch.
- Booking holds expire after `BOOKING_HOLD_MINUTES` (20 by default).
- `BOOKING_FEE_PERCENT` defaults to 0%.
- In-app cancellations are subject to `CANCEL_HOURS_BEFORE_CHECKIN` (24 hours by default). A production refund requires a payment provider; no refunds can be sent while payment mode is disabled.
- Reviews are available only to the guest who booked after the checkout date has passed.

## Database and API references

- [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md) — exact Supabase CLI terminal workflow.
- [`docs/FREE_SERVICES_SETUP.md`](docs/FREE_SERVICES_SETUP.md) — free tools, quotas and unavailable paid-dependent features.
- [`docs/BACKEND_SETUP.md`](docs/BACKEND_SETUP.md) — API startup and environment variables.
- [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md) — endpoint catalogue and sample payloads.
- [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md) — database tables and relationships.
- [`docs/WEBSITE_HOST_APPLICATIONS.md`](docs/WEBSITE_HOST_APPLICATIONS.md) — connect the website host application form.
- [`docs/PRODUCTION_CHECKLIST.md`](docs/PRODUCTION_CHECKLIST.md) — security and launch checks.

## Verification status in this workspace

- Backend JavaScript source syntax checks and booking/date calculation tests have been run.
- The Supabase migration has been reviewed and prepared, but it has **not** been pushed to your Supabase project; that action must be run from your signed-in Windows terminal.
- No live Postgres connection, API deployment, image upload or provider transaction has been executed from this workspace.
- Full Expo Go and physical Android/iOS testing still needs to be performed on your connected machine after `npm install`.

## Security

Never commit `.env` files. Never put `DATABASE_URL`, the Supabase `service_role` key, JWT secrets or `PAYOUT_ENCRYPTION_KEY` into the Expo app. The migration enables RLS on BookInn public tables with no mobile-client policies; the Express API connects with the private database role and enforces access checks. Use HTTPS and a real backup/restore plan before any public launch.
