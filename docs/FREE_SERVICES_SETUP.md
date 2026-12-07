# BookInn zero-paid-service setup

This configuration deliberately avoids paid APIs and recurring provider subscriptions while the project is being developed. It uses free/open-source tools and keeps transaction-dependent features disabled until BookInn is ready to fund them.

## What is enabled now

| Feature | Budget setup | What it can do now | Limit or caveat |
|---|---|---|---|
| Database | Supabase Free Postgres | Store users, properties, room types, bookings, messages, reviews, ledger and notifications | Free quotas apply; projects may pause after inactivity |
| Image storage | Supabase Storage | Save property, room, avatar and application images | 1 GB Free storage quota; app limits each image to 5 MB |
| Maps | OpenStreetMap + Leaflet | Show maps and property pins in the app | Public tile servers are best-effort and have usage policies; no SLA |
| Place search | OSM Nominatim | Search and reverse-geocode locations in Ghana | Public server has a strict maximum of 1 request/second; not a live autocomplete service |
| Email codes | Console development mode | Print verification/reset codes in the backend terminal for local testing | No actual email is delivered |
| Notifications | In-app database notifications | Save and show unread notifications | Remote push is disabled until credentials and push infrastructure are configured |
| Authentication | Existing Express + bcrypt + JWT | Register, login, refresh tokens, verification and password-change flows | Email codes are console-only until a sender or another verified mail option is configured |
| Online payments | Disabled | Prevent accidental real charges | No card/Mobile Money checkout until a payment provider is enabled |
| Host MoMo details | Encrypted database storage | Save and manage payout preferences | No automatic host transfer without a payment/transfer provider |
| Realtime chat | API-based messages | Send and retrieve messages by polling/API calls | No live WebSocket delivery in this budget setup |

## 1. Supabase Free plan

Use one new Supabase project dedicated to BookInn. Supabase's published Free plan currently includes two active projects, 500 MB database size per project, 1 GB file storage and 5 GB uncached egress, with projects pausing after one week of inactivity. Check the current [Supabase pricing page](https://supabase.com/pricing) before relying on any quota because plan limits can change.

For a low-cost development setup:

- Keep only BookInn in this project; do not reuse the OTMA project.
- Upload compressed JPG/WEBP photos and remove unused images.
- Avoid loading large images at full resolution in list cards.
- Export important data regularly. Do not treat the Free plan as a production backup strategy.
- Expect an inactive development project to pause; reopen/resume it in the dashboard if Supabase pauses it.

## 2. OpenStreetMap maps — no Google Maps key

BookInn uses Leaflet inside `react-native-webview` and the public OpenStreetMap tile service. No Google Maps billing account or API key is required by this implementation.

The map view is in:

```text
src/components/OpenStreetMapView.tsx
```

The server-side search and reverse-geocoding code is in:

```text
backend/src/services/maps.js
backend/src/routes/integrations.js
```

Map tiles use:

```text
https://tile.openstreetmap.org/{z}/{x}/{y}.png
```

The public tile service requires visible OpenStreetMap attribution, normal interactive use, compliant caching and a valid application identity. It is best-effort, has no service-level guarantee, and must not be used for bulk/offline tile downloads. See the [OpenStreetMap Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/).

Location search uses the public Nominatim service. Its usage policy imposes an absolute maximum of one request per second, requires a valid identifying User-Agent/contact and attribution, and does not permit client-side autocomplete on the public service. See the [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/).

The implementation therefore:

- Performs place search only after a user taps the Search locations button.
- Sends the request through Express, not directly from every phone.
- Serializes calls at 1.1 seconds per API process.
- Caches matching requests for seven days in memory.
- Restricts location search to Ghana.
- Includes OpenStreetMap attribution.

This is suitable only for modest early testing and carefully limited traffic. The rate limit/cache is per running API process, not shared across multiple API instances. If real traffic grows, use a dedicated geocoding/tile provider or operate your own OSM-based service. Do not bypass public-service rate limits.

## 3. Supabase Storage — no Cloudinary

The migration creates a public-read bucket named `bookinn-media`. Uploads are not made directly from the mobile application using a secret key. Instead:

1. Expo app sends an authenticated multipart image request to Express.
2. Express checks the user's role and the file type/size.
3. Express uploads to Supabase Storage using the server-only `SUPABASE_SERVICE_ROLE_KEY`.
4. The API returns the public image URL for the property/room record.

Accepted formats: JPG, PNG and WEBP. Maximum size: 5 MB per file.

Configure only these variables in `backend/.env`:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_JWT
SUPABASE_STORAGE_BUCKET=bookinn-media
```

Use the legacy `service_role` JWT key from the BookInn project API settings for this implementation. Never add this key to the root Expo `.env`, app config, source code or a public repository. The client has no Storage write policy.

## 4. Email verification without a mail API

For local development, leave `BREVO_API_KEY` and `EMAIL_FROM_ADDRESS` blank and keep:

```dotenv
NODE_ENV=development
EMAIL_MODE=console
```

When a verification, password-reset or password-change code is requested, the backend prints it to the terminal running `npm run dev`. Enter that code in the app. No email leaves the computer.

This is a development-only workflow. Do not set `NODE_ENV=production` and expose console codes to real users. Before public launch, configure a sender that can reliably deliver transactional email or migrate the account flow to a suitable managed auth/email option. No email provider is enabled in this zero-paid setup.

## 5. Payments and Mobile Money

Online checkout is deliberately disabled:

```dotenv
PAYMENT_MODE=disabled
```

The Paystack adapter remains in the codebase for a future stage, but it refuses payment requests unless BookInn explicitly enables it and supplies credentials. This prevents the UI/API from pretending that a payment has been received.

In this configuration:

- Do not accept a booking as paid based on a screenshot or an unverified user statement.
- Do not manually mark a payment successful from the mobile app.
- Hosts can save their MoMo payout account details. They are encrypted at rest using `PAYOUT_ENCRYPTION_KEY`.
- Automated payouts are disabled because there is no transfer provider.
- Refunds cannot be submitted to a provider until a payment provider is configured.

A payment gateway may have no fixed monthly subscription but normally charges transaction fees. It is intentionally not activated because the current request is to avoid paid services and fees.

## 6. In-app and push notifications

In-app notifications are saved in the BookInn database and can be loaded by the API. Push registration/sending is disabled by default:

```dotenv
PUSH_NOTIFICATIONS_ENABLED=false
EXPO_PUBLIC_ENABLE_PUSH=false
```

No Expo access token, FCM service-account key or Apple APNs credential is needed for this stage. When you later want device push, add the credentials through EAS/server environment and enable the push flag.

## 7. API hosting during development

Supabase hosts the database and Storage, but it does not automatically host this Express API. For this budget setup:

- Run `backend` locally on your Windows PC with `npm run dev`.
- Connect a phone running Expo Go to the same Wi-Fi and use your PC's LAN IPv4 address in the Expo API URL.
- Keep the API terminal running while testing.

This is not public deployment. Other users outside your local network cannot rely on the API while it runs only on your PC. A public launch requires hosting the Express API on a suitable service or moving API logic to Supabase Edge Functions. Check the chosen host's free-tier limits and terms; do not assume a free tier is permanent or suitable for a payment backend.

## 8. Zero-cost environment checklist

Root `.env`:

```dotenv
EXPO_PUBLIC_BACKEND_MODE=api
EXPO_PUBLIC_API_URL=http://YOUR_PC_LAN_IP:4000/api/v1
EXPO_PUBLIC_ENABLE_PUSH=false
```

`backend/.env`:

```dotenv
NODE_ENV=development
DATABASE_URL=YOUR_BOOKINN_SUPABASE_SESSION_POOLER_URL
DATABASE_SSL=true
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_JWT
SUPABASE_STORAGE_BUCKET=bookinn-media
EMAIL_MODE=console
PAYMENT_MODE=disabled
PUSH_NOTIFICATIONS_ENABLED=false
```

Also set three unique JWT secrets, the payout encryption key, and your initial admin details. Never reuse the example values.
