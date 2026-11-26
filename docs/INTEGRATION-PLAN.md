# Backend Integration Plan

The current mobile app is a UI prototype. The supplied website archive did not contain a backend contract, so the API calls below are integration requirements rather than existing routes.

| Area | Required backend capability | Client screen(s) |
|---|---|---|
| Authentication | Register, login, refresh/logout, reset password, current user, role/permission checks | Sign in, sign up, forgot password, profile |
| Discovery | Search/filter properties, categories, property details, media URLs, availability | Home, search, filters, property, gallery, location |
| Guest account | Profile read/update, bookmark CRUD, travel history | Profile, personal details, bookmarks, travel history |
| Booking | Availability validation, price calculation, create/cancel booking, booking status | Booking, payment, success, ticket, bookings |
| Payments | Provider payment initiation, callback/webhook verification, refund state, transaction records | Payment, payment details, success |
| Tickets | Signed booking reference, QR payload, PDF ticket generation/download | Ticket |
| Reviews | Create review, list reviews, moderation | Property, review |
| Host | Property CRUD, media upload, booking management, payout data | Dashboard, listings, create listing, insights |
| Messaging | Conversations, messages, read receipts, realtime/polling | Messages |
| Admin | User and role management, listing approval, booking oversight, reports, audit logs | Admin dashboard, host listings, host settings, insights |

## Security rules

- Never embed a Supabase service-role key, database password, payment secret or admin secret in the app bundle.
- Enforce permissions on the server for every host/admin mutation. Hiding a button is not access control.
- Calculate prices and verify payment status on the server.
- Validate booking availability again immediately before creating a booking.
- Do not trust client-side role selection for production. Resolve the signed-in user's role from the backend.
- Upload media through short-lived signed upload URLs or an authenticated upload endpoint.
