# BookInn API Reference

Base URL: `http://localhost:4000/api/v1` locally, or the deployed HTTPS API base. JSON requests should use `Content-Type: application/json`. Protected endpoints use `Authorization: Bearer <accessToken>`. API errors have the shape `{ "success": false, "error": { "code", "message", "details?" } }`.

## Authentication

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register` | Public | Create guest account; sends email verification code |
| POST | `/auth/verify-email` | Public | Verify six-digit code and create session |
| POST | `/auth/login` | Public | Sign in verified guest/approved host/admin |
| POST | `/auth/refresh` | Refresh token | Rotate access + refresh tokens |
| POST | `/auth/logout` | Signed in | Revoke refresh tokens |
| POST | `/auth/password/reset/request` | Public | Send reset code; also activates invited approved host accounts |
| POST | `/auth/password/reset/confirm` | Public | Verify code and set password |
| POST | `/auth/password/change/request` | Signed in | Send email code for authenticated password change |
| POST | `/auth/password/change/confirm` | Signed in | Verify code, change password, revoke sessions |
| POST | `/auth/host/activate` | Public | Alternate explicit approved-host activation endpoint |
| GET | `/auth/me` | Signed in | Current account |
| PATCH | `/auth/me` | Signed in | Update name, phone, avatar URL or date of birth |

Example registration:

```json
{"name":"Ama Mensah","email":"ama@example.com","phone":"+233240000000","password":"a-long-password"}
```

Example verification:

```json
{"email":"ama@example.com","code":"123456"}
```

Use the `accessToken` for API requests. Persist both access and refresh tokens in secure device storage; do not use AsyncStorage for refresh tokens. The mobile API client uses Expo SecureStore and rotates a refresh token when an access token expires.

## Host applications — existing website and admin

| Method | Route | Access | Purpose |
|---|---|---|---|
| POST | `/host-applications` | Public website form | Submit application |
| GET | `/host-applications/mine` | Signed in | Applicant's application history |
| GET | `/host-applications/admin?status=pending` | Admin | Review queue |
| PATCH | `/host-applications/admin/:id/decision` | Admin | Approve or reject with optional note |

Decision body:

```json
{"status":"approved","decisionNote":"Business documents reviewed."}
```

See `WEBSITE_HOST_APPLICATIONS.md` for the full website contract.

## Properties and room types

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/properties` | Public | Search published properties |
| GET | `/properties/:id` | Public | Property details with room types, amenities and images |
| GET | `/properties/mine` | Approved host | Host's own listings |
| POST | `/properties` | Approved host | Create property including at least one room type |
| PATCH | `/properties/:id` | Owner host | Edit property details |
| POST | `/properties/:id/publish` | Owner host | Submit/publish listing according to API checks |
| DELETE | `/properties/:id` | Owner host | Archive listing |
| POST | `/properties/:id/room-types` | Owner host | Add a room/unit type |
| PATCH | `/properties/:id/room-types/:roomTypeId` | Owner host | Edit room type |
| DELETE | `/properties/:id/room-types/:roomTypeId` | Owner host | Deactivate room type if no active bookings prevent it |
| POST | `/integrations/uploads` | Signed in; approved host for property/room photos | Multipart upload through Express to the Supabase `bookinn-media` bucket (JPG/PNG/WEBP, max 5 MB) |

Property creation example:

```json
{
  "name":"Wame Hostel",
  "kind":"Hostel",
  "description":"Secure student accommodation near campus.",
  "address":"Kumasi, Ashanti Region, Ghana",
  "area":"Ayeduase",
  "city":"Kumasi",
  "region":"Ashanti",
  "countryCode":"GH",
  "latitude":6.6745,
  "longitude":-1.5716,
  "amenities":["Security","High speed internet"],
  "photos":[{"url":"https://YOUR_PROJECT_REF.supabase.co/storage/v1/object/public/bookinn-media/property/...","publicId":"...","isCover":true}],
  "roomTypes":[
    {
      "name":"2-in-1 Shared Room",
      "description":"Two-person shared room.",
      "capacity":2,
      "price":9600,
      "pricePeriod":"year",
      "availableUnits":3,
      "unitLabel":"room",
      "amenities":["Study desk","Wardrobe","Wi-Fi"],
      "photos":[{"url":"https://YOUR_PROJECT_REF.supabase.co/storage/v1/object/public/bookinn-media/room/...","publicId":"..."}]
    }
  ]
}
```

`pricePeriod` is `night` or `year`. Each room type has its own price, stock, capacity, images and amenities. Prices are GHS.

Search query parameters include `q`, `type`, `minPrice`, `maxPrice`, `minRating`, `guests`, `amenities`, `limit` and `offset`.

## Bookings, tickets and payments

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/bookings/availability` | Public | Check room type stock for dates and requested units |
| POST | `/bookings` | Guest | Create temporary booking hold |
| GET | `/bookings/mine` | Guest | Guest booking history |
| GET | `/bookings/host` | Approved host | Host's own bookings |
| GET | `/bookings/:id` | Guest, owning host or admin | Booking detail |
| POST | `/bookings/:id/cancel` | Owning guest | Cancel within policy and initiate refund if paid |
| POST | `/bookings/:id/check-in` | Owning host | Mark a stay checked in on the check-in date |
| GET | `/bookings/:id/ticket` | Owning guest | Server-generated secure QR ticket |
| POST | `/bookings/tickets/scan` | Approved host | Validate and consume one-time QR token |
| POST | `/payments/initialize` | Guest | Start payment; returns `PAYMENTS_DISABLED` while `PAYMENT_MODE=disabled` |
| GET | `/payments/verify/:reference` | Owning guest | Verify payment status with the configured provider (not available in budget mode) |
| POST | `/webhooks/paystack` | Paystack server | Optional signed provider events; unused while payments are disabled |

Create booking example:

```json
{"roomTypeId":"ROOM_TYPE_UUID","checkIn":"2027-01-10","checkOut":"2027-01-14","guests":2,"units":1,"paymentMethod":"mobile_money"}
```

Payment initialization example:

```json
{"bookingId":"BOOKING_UUID","method":"mobile_money","phone":"0240000000","provider":"mtn"}
```

Payment method is `mobile_money`, `card` or `bank_transfer`. For MoMo the provider is `mtn`, `atl` or `vod`. Always verify the payment through the API or accept the validated webhook; never treat the mobile redirect/return as proof of payment.

## Guest account, reviews and communication

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/account/bookmarks` | Signed in | List saved properties |
| POST | `/account/bookmarks/:propertyId` | Guest | Save property |
| DELETE | `/account/bookmarks/:propertyId` | Signed in | Remove bookmark |
| GET | `/account/notifications` | Signed in | List notifications + unread count |
| PATCH | `/account/notifications/read-all` | Signed in | Mark all read |
| PATCH | `/account/notifications/:id/read` | Signed in | Mark one read |
| POST | `/account/push-devices` | Signed in | Register Expo push token |
| DELETE | `/account/push-devices` | Signed in | Deactivate push token |
| GET | `/account/travel-history` | Guest | Stays and review state |
| GET | `/reviews/property/:propertyId` | Public | Published reviews |
| POST | `/reviews` | Guest | Review own eligible stay after checkout |
| POST | `/reviews/:id/reply` | Owning host | Reply to review on own listing |
| GET | `/messages` | Signed in participant | List conversations |
| POST | `/messages` | Guest or host | Start/property inquiry or booking conversation |
| GET | `/messages/:id/messages` | Participant | Get conversation messages |
| POST | `/messages/:id/messages` | Participant | Send message/attachment URL |
| PATCH | `/messages/:id/read` | Participant | Mark conversation read |

## Host dashboard and payouts

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/host/overview?period=month` | Approved host | Host KPIs, revenue timeline, recent bookings |
| GET | `/host/analytics` | Approved host | Listing/room-type analytics and booking history; optional `propertyId`, `from`, `to`, `period` |
| GET | `/host/payout/balance` | Approved host | Available ledger balance and configured accounts |
| GET | `/host/payout-accounts` | Approved host | Own payout accounts |
| POST | `/host/payout-accounts` | Approved host | Save Ghana MoMo account details encrypted (provider verification is disabled in budget mode) |
| PATCH | `/host/payout-accounts/:id/primary` | Owner host | Change primary payout destination |
| DELETE | `/host/payout-accounts/:id` | Owner host | Deactivate payout account |
| GET | `/host/payouts` | Approved host | Payout history |
| POST | `/host/payouts` | Approved host | Request transfer; returns `PAYOUTS_DISABLED` in budget mode |

Add MoMo account body:

```json
{"accountName":"Ama Mensah","phone":"0240000000","network":"mtn","isPrimary":true}
```

Networks are `mtn`, `atl` and `vod`. In the current zero-paid-service setup, the MoMo account is saved encrypted but has no provider recipient verification; automatic transfers are disabled and the payout-request endpoint returns `PAYOUTS_DISABLED`.

## Platform admin

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/admin/overview` | Admin | Overall platform metrics, monthly platform fees, bookings, users, properties and top listings |
| GET | `/admin/users` | Admin | Search user directory; optional role/state filters |
| PATCH | `/admin/users/:id/state` | Admin | Activate, suspend or close account; revokes refresh tokens when disabled |
| GET | `/admin/bookings` | Admin | Platform booking directory |
| GET | `/admin/refunds` | Admin | Refunds including items marked for manual review |
| GET | `/admin/payouts` | Admin | Host transfers, including processing/reconciliation items |
| GET | `/admin/audit` | Admin | Audit trail |
| GET | `/admin/reports/revenue` | Admin | Gross booking and platform-fee report by property/host/date |

Admins do not have host-only listing or payout endpoints; those routes require the approved host role.

## Integrations / operational

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/integrations/maps/search?q=...` | Signed in | User-triggered Ghana location search through Nominatim; no autocomplete |
| GET | `/integrations/maps/reverse?lat=...&lon=...` | Signed in | Reverse-geocode coordinates through Nominatim |
| POST | `/integrations/uploads` | Signed in | Authenticated image upload through Express to Supabase Storage |
| GET | `/health` or `/api/v1/health` | Public | Health check |

## Common error codes

Errors have a stable `error.code`. Examples include `INVALID_CREDENTIALS`, `EMAIL_NOT_VERIFIED`, `HOST_NOT_APPROVED`, `INSUFFICIENT_AVAILABILITY`, `BOOKING_HOLD_EXPIRED`, `PAYMENTS_DISABLED`, `CANCELLATION_WINDOW_CLOSED`, `REVIEW_NOT_ELIGIBLE`, and `PAYOUT_ACCOUNT_REQUIRED`. The mobile client should show `error.message` and not assume every network error means a payment failed.
