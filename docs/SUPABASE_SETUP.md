# Push BookInn database tables to Supabase (Windows / VS Code)

This is the recommended database workflow for BookInn. It uses the Supabase Free plan and the Supabase CLI, similar to the migration workflow used for the OTMA Streetlight Portal.

> **Important:** Create a separate Supabase project named `BookInn`. Do not link this folder to the OTMA Streetlight Portal project. The BookInn migration creates its own `public.users`, properties, room types, bookings, payments and other tables. Mixing these tables into OTMA could collide with existing data and policies.

## 1. Create the Supabase project

1. Open [Supabase Dashboard](https://supabase.com/dashboard).
2. Create a new organization only if you do not already have one.
3. Select **New project** and name it `BookInn`.
4. Select the **Free** plan.
5. Choose a database password and save it somewhere private (a password manager is best). You will need it when linking the CLI and configuring the API.
6. Choose a nearby region and wait for the project to finish provisioning.

Get the project reference from the dashboard URL:

```text
https://supabase.com/dashboard/project/YOUR_PROJECT_REF
```

The project reference is the value after `/project/`. Do not share your database password, access token or service-role key in chat.

## 2. Open the correct folder in VS Code

Extract the BookInn project ZIP. Open the **project root** that contains these items:

```text
BookInn-Mobile-Expo/
  App.tsx
  backend/
  docs/
  supabase/
    config.toml
    migrations/
      20261207090000_bookinn_initial_schema.sql
```

Open Terminal > New Terminal. Check Node.js:

```powershell
node --version
npm --version
```

Use Node.js 22.13 or later for this project.

## 3. Sign in to the Supabase CLI

Run these commands from the project root, not from `backend`:

```powershell
npx supabase@latest --version
npx supabase@latest login
```

The login command opens a browser. Sign in to the Supabase account that owns the new BookInn project and authorize the CLI.

## 4. Link this folder to the BookInn project

```powershell
npx supabase@latest link --project-ref YOUR_PROJECT_REF
```

Replace `YOUR_PROJECT_REF` with the reference from the BookInn dashboard URL. The CLI asks for the database password you chose when creating the project. Enter it in the terminal prompt only. Do not put it in source code or send it to anyone.

If the CLI asks which project to link, double-check that the selected project is **BookInn**, not OTMA Streetlight Portal.

## 5. Review the migration before pushing

First list the migration history:

```powershell
npx supabase@latest migration list --remote
```

Then preview exactly what the CLI intends to apply:

```powershell
npx supabase@latest db push --dry-run --remote
```

For a newly created, empty BookInn project, the dry run should show this migration:

```text
20261207090000_bookinn_initial_schema.sql
```

The migration creates the BookInn tables, indexes, enum types, update triggers, Row Level Security settings and the `bookinn-media` Storage bucket.

**Stop before pushing** if the CLI reports unexpected existing tables, a migration-history conflict, or the target is not your new BookInn project. Do not use `db reset` to fix this on a remote project; reset is destructive.

## 6. Push the tables to Supabase

When the dry run shows the expected migration and correct target, run:

```powershell
npx supabase@latest db push --remote
```

Read the target project confirmation and answer `y` only when it clearly identifies your BookInn project.

Then verify the migration history:

```powershell
npx supabase@latest migration list --remote
```

The migration timestamp should now appear as applied on the remote database.

## 7. Confirm the tables in Supabase Dashboard

1. Open the BookInn project in Supabase.
2. Select **Table Editor**.
3. Select the `public` schema.
4. Confirm the BookInn tables appear, including:
   - `users`
   - `host_applications`
   - `properties`
   - `property_images`
   - `property_amenities`
   - `room_types`
   - `room_type_images`
   - `room_type_amenities`
   - `bookings`
   - `payments`
   - `refunds`
   - `payout_accounts`
   - `host_payouts`
   - `ledger_entries`
   - `reviews`
   - `conversations`
   - `conversation_participants`
   - `messages`
   - `notifications`
   - `push_devices`
   - `audit_logs`
5. Open **Storage** and confirm the `bookinn-media` bucket exists.

The migration enables RLS on BookInn public tables and deliberately creates no direct mobile-client policies. The existing Express API accesses the database using a server-side Postgres connection and enforces the application's access rules. Do not add broad `anon` or `authenticated` policies to these tables, and never place the database connection string or service-role key in Expo's `.env`.

## 8. Get the database connection string for Express

In the Supabase BookInn dashboard:

1. Select **Connect**.
2. Choose **Session pooler** (recommended here for a long-running Node/Express server and IPv4-compatible connections).
3. Copy the connection string.
4. Open `backend/.env.example`, copy it to `backend/.env`, and replace the `DATABASE_URL` placeholder with that connection string.
5. Keep `DATABASE_SSL=true`.

PowerShell:

```powershell
cd backend
Copy-Item .env.example .env
```

The `DATABASE_URL` belongs only in `backend/.env`. Do not put it in the root Expo `.env`, `app.json`, GitHub, screenshots or messages.

## 9. Configure Supabase Storage for images

In the same BookInn project, open **Project Settings > API Keys** and find the legacy `service_role` key (JWT). Put the following values in `backend/.env`:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_KEY
SUPABASE_STORAGE_BUCKET=bookinn-media
```

The `service_role` key bypasses Storage RLS and must remain server-only. The Expo app sends an authenticated upload to Express; Express validates the user's role and image, then uploads the file to the `bookinn-media` bucket. The bucket is public-read for listing photos; clients do not receive write permission.

The migration sets an image size limit of 5 MB and only permits JPG, PNG and WEBP. Keep property/room images compressed to stay within the Free storage allowance.

## 10. Create the first BookInn platform admin

Still in `backend/.env`, set your own admin name, email and a strong unique password (at least 14 characters). Generate secrets by running the command three times:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Use the three separate outputs for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `TOKEN_HASH_SECRET`.

Generate the payout encryption key (64 hex characters):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Use the result for `PAYOUT_ENCRYPTION_KEY`. Even though automated payouts are disabled in the free setup, this key encrypts saved Mobile Money details. Back it up securely; losing it can make saved account numbers unreadable.

Install and create the admin:

```powershell
npm install
npm run db:admin
```

Do **not** run `npm run db:migrate` against the Supabase project. That script is for a separate standalone PostgreSQL database. Supabase's CLI tracks remote migration history in `supabase_migrations.schema_migrations`; use `supabase db push --remote` for this Supabase project.

## 11. Start the API and connect Expo Go

Open a terminal in `backend`:

```powershell
npm run dev
```

Check the API:

```powershell
Invoke-RestMethod http://localhost:4000/api/v1/health
```

In a second terminal, from the project root, copy the Expo environment template:

```powershell
Copy-Item .env.example .env
ipconfig
```

Use your computer's active Wi-Fi IPv4 address in the Expo `.env`:

```dotenv
EXPO_PUBLIC_BACKEND_MODE=api
EXPO_PUBLIC_API_URL=http://YOUR_PC_WIFI_IPV4:4000/api/v1
EXPO_PUBLIC_ENABLE_PUSH=false
```

Do not use `localhost` in the phone's API URL. Your phone and PC must be on the same Wi-Fi network. Allow port 4000 through Windows Defender Firewall on a private network if prompted.

Start the app:

```powershell
npm install
npx expo install --fix
npx expo-doctor
npm run typecheck
npx expo start --lan
```

## 12. Future schema changes

Once the first migration is pushed, never edit that applied SQL file. Create a new migration for every future schema change:

```powershell
npx supabase@latest migration new add_your_change_name
```

Edit the newly created `.sql` file under `supabase/migrations`, preview it, then push:

```powershell
npx supabase@latest db push --dry-run --remote
npx supabase@latest db push --remote
```

Do not make structural changes directly in the remote Table Editor after adopting migrations. Keep schema changes in migration files so your local project and Supabase migration history stay synchronized.

## Troubleshooting

### `Cannot find project ref` or project not linked

Run `npx supabase@latest link --project-ref YOUR_PROJECT_REF` again from the project root.

### Password authentication failed

Check the database password used for the Supabase project. This is the database password, not your Supabase website login password and not the service-role key. If forgotten, reset the database password through Supabase Dashboard and update `backend/.env`.

### `Tenant or user not found` / connection errors

Re-copy the **Session pooler** string from the BookInn project's Connect panel. Make sure the username includes the project reference when Supabase displays it that way. URL-encode any reserved characters in the password.

### Migration history mismatch

Do not run `db reset` on the remote database. Stop, inspect `migration list --remote` and the existing tables, and reconcile the history before proceeding. Do not run `migration repair` unless you understand exactly which migration has or has not been applied.

### No Docker available

That is fine for this remote push workflow. `supabase start`, local Studio and `supabase db reset` require a local Supabase stack (normally Docker), but linking and pushing migrations to your hosted project does not require starting Docker.
