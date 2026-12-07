# Backend Setup — Supabase Postgres + Express on Windows

BookInn uses Supabase for hosted PostgreSQL and Storage, while the API remains a separate Node/Express process. During development, run Express on your PC and test with Expo Go over the same Wi-Fi.

For the first Supabase table deployment, follow [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md). This guide covers the API after the schema is pushed.

## Prerequisites

- Node.js 22.13 or newer.
- VS Code.
- A new Supabase project named BookInn (Free plan for initial development).
- Supabase CLI available through `npx supabase@latest`.

No Docker or local PostgreSQL installation is required for the hosted Supabase workflow. Do not run `supabase start` or `supabase db reset` for this process.

## Configure the API

Open a terminal in the `backend` folder:

```powershell
Copy-Item .env.example .env
npm install
```

In `backend/.env`, configure:

- `DATABASE_URL`: BookInn project's Session Pooler connection string from Dashboard > Connect.
- `DATABASE_SSL=true`.
- `SUPABASE_URL` and server-only legacy `SUPABASE_SERVICE_ROLE_KEY` for the `bookinn-media` bucket.
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `TOKEN_HASH_SECRET`: three independent random values, each at least 32 characters.
- `PAYOUT_ENCRYPTION_KEY`: 64-character hex value generated from 32 random bytes.
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`: your first platform-admin details; password must be at least 14 characters.
- `APP_ORIGINS`: exact browser origins for the website. Native mobile requests are handled separately.

Generate each JWT secret (run three times):

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Generate the payout encryption key:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep the following defaults for the zero-paid-service stage:

```dotenv
EMAIL_MODE=console
PAYMENT_MODE=disabled
PUSH_NOTIFICATIONS_ENABLED=false
```

## Create the platform admin

After the Supabase migration has been pushed and the API can connect to Postgres:

```powershell
npm run db:admin
```

This creates or refreshes the platform administrator specified in `backend/.env`. Do not use demo credentials.

## Run the API

```powershell
npm run dev
```

Health endpoint:

```powershell
Invoke-RestMethod http://localhost:4000/api/v1/health
```

Expected result has `success: true` and `service: bookinn-api`.

## Connect Expo Go

From the project root, copy `.env.example` to `.env`, run `ipconfig` and set:

```dotenv
EXPO_PUBLIC_BACKEND_MODE=api
EXPO_PUBLIC_API_URL=http://YOUR_PC_WIFI_IPV4:4000/api/v1
EXPO_PUBLIC_ENABLE_PUSH=false
```

Run from the project root:

```powershell
npm install
npx expo install --fix
npx expo-doctor
npm run typecheck
npx expo start --lan
```

Keep the API terminal open. Your phone and PC must be on the same Wi-Fi. Use the PC's Wi-Fi IPv4 address; `localhost` on a phone refers to the phone itself.

## Which migration command should I use?

For this Supabase project, use from the project root:

```powershell
npx supabase@latest db push --dry-run --remote
npx supabase@latest db push --remote
```

Do **not** run `npm run db:migrate` against Supabase. That script only applies the standalone SQL files in `backend/db/migrations` and maintains a separate `schema_migrations` table. Supabase CLI owns the remote migration history in `supabase_migrations.schema_migrations`.

## Email behaviour

With no email provider configured and `NODE_ENV=development`, verification/reset/change codes print in the terminal running Express. This is only for local testing; it does not deliver an email. In production, the API rejects email-code requests without a delivery provider rather than pretending an email was sent.

## Payments and payouts

`PAYMENT_MODE=disabled` makes payment initialization fail safely. Hosts can save encrypted MoMo account preferences, but transfers cannot be requested. Do not mark a booking paid manually from the client. A payment provider and a complete test/reconciliation process are required before live paid bookings, refunds or automatic host transfers.

## Development server limitations

The Supabase database is hosted, but Express is running on your PC. The API is reachable only while your computer is on and connected to the network. For remote users/public release, host Express or move its routes to an appropriate serverless backend. Review that provider's current free-tier limits and terms before choosing it.
