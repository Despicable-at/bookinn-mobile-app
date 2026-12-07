# Provider Setup — Free Services Only

This guide documents the integrations enabled in the current budget-first BookInn build. The active configuration requires no Google Maps, Cloudinary, Brevo, Paystack or Expo push credentials.

## 1. Supabase Free — PostgreSQL and image storage

Create a dedicated BookInn project at [Supabase Dashboard](https://supabase.com/dashboard). The schema is deployed with the Supabase CLI. Follow [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md) for the complete terminal workflow.

The API uses:

```dotenv
DATABASE_URL=YOUR_BOOKINN_SESSION_POOLER_CONNECTION_STRING
DATABASE_SSL=true
SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_LEGACY_SERVICE_ROLE_JWT
SUPABASE_STORAGE_BUCKET=bookinn-media
```

`DATABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` belong only in `backend/.env`. Never expose them in Expo variables, source code, public logs or a Git repository.

The migration creates a public-read `bookinn-media` bucket. Uploads are proxied through Express, which checks authentication, role, MIME type and the 5 MB size limit. The app does not get a Storage write key.

## 2. OpenStreetMap and Nominatim — maps without a Google key

No API key is needed.

- Tiles: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`
- Search/reverse geocoding: `https://nominatim.openstreetmap.org`
- Mobile map rendering: Leaflet inside `react-native-webview`.
- Backend code: `backend/src/services/maps.js`.
- Mobile map component: `src/components/OpenStreetMapView.tsx`.

The map displays OpenStreetMap attribution. Public tiles have a usage policy and no uptime guarantee. Nominatim's public geocoder allows at most one request per second and must not be used for client-side autocomplete. BookInn searches only after the user explicitly taps the location-search action, throttles requests and caches results. Read and comply with:

- [OpenStreetMap Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/)
- [Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)

Do not make parallel requests from every app client, bulk download tiles, remove attribution or use the public service as if it were a high-volume commercial SLA. For higher volume, switch to a dedicated provider or self-host the OSM services.

Set a truthful User-Agent and BookInn contact email in `backend/.env`:

```dotenv
NOMINATIM_USER_AGENT=BookInnMobile/1.0
NOMINATIM_CONTACT_EMAIL=YOUR_REAL_SUPPORT_EMAIL
```

## 3. Email codes — console mode for development

No email service is enabled by default. Keep:

```dotenv
NODE_ENV=development
EMAIL_MODE=console
BREVO_API_KEY=
EMAIL_FROM_ADDRESS=
```

Codes for email verification, password resets, password changes and host activation are printed in the API terminal. This allows you to build and test the account flows without an email API. It is not appropriate for production; do not expose development codes to real users.

## 4. Payments and payouts — disabled

No payment provider is enabled. Keep:

```dotenv
PAYMENT_MODE=disabled
PAYSTACK_SECRET_KEY=
PAYSTACK_WEBHOOK_SECRET=
```

The Paystack adapter is inactive and returns a clear `PAYMENTS_DISABLED` response. This prevents accidental payment attempts. No transaction is charged, no automatic refund can be sent and no host transfer can be made. Hosts can add an encrypted MoMo payout preference, but the account is not verified by a provider and is not eligible for automatic payout.

## 5. Push notifications — disabled

In-app notification records are stored in Supabase and loaded through Express. Remote push is disabled:

```dotenv
PUSH_NOTIFICATIONS_ENABLED=false
EXPO_PUBLIC_ENABLE_PUSH=false
EXPO_ACCESS_TOKEN=
```

No EAS access token, Android FCM service account or Apple APNs key is needed for the current stage.

## 6. Explicitly inactive integrations

The following services are not used in the current budget configuration:

| Service | Previous purpose | Current replacement/status |
|---|---|---|
| Google Maps / Places | Native maps and autocomplete | OpenStreetMap + Leaflet + user-triggered Nominatim search |
| Cloudinary | Property and room photos | Supabase Storage |
| Brevo | Transactional email | Development console codes only |
| Paystack | Checkout, refunds and transfers | Payments/payout transfers disabled |
| Expo Push | Device push delivery | In-app notifications only |

Do not add their keys to either `.env` file. If the budget changes later, each can be added behind a feature flag with the provider-specific setup and testing documented separately.
