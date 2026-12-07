# BookInn Readiness Checklist — Budget Development Stage

This checklist distinguishes what can be tested with the current free setup from what must be completed before BookInn serves public customers or handles money.

## Supabase and database

- [ ] Create a separate BookInn Supabase project; do not reuse OTMA Streetlight Portal.
- [ ] Run `npx supabase@latest login` and `npx supabase@latest link --project-ref YOUR_PROJECT_REF` from the project root.
- [ ] Review `npx supabase@latest db push --dry-run --remote` and confirm the correct BookInn target.
- [ ] Run `npx supabase@latest db push --remote` and confirm the migration is recorded remotely.
- [ ] Verify all expected BookInn tables and the `bookinn-media` bucket in the dashboard.
- [ ] Confirm RLS is enabled on all public BookInn data tables and there are no broad client policies.
- [ ] Configure Express with the Supabase Session Pooler URL and TLS.
- [ ] Back up the payout encryption key and all server-side secrets securely.
- [ ] Test database export/restore. Do not rely on the free project as the only copy of important production data.

## Accounts and roles

- [ ] Create the platform admin with `npm run db:admin` and a unique strong password.
- [ ] Test guest register, development verification code, login, token refresh, logout and password reset.
- [ ] Confirm verification/reset codes appear only in the development backend terminal.
- [ ] Test website host application creation and admin approval.
- [ ] Confirm pending/rejected host applicants cannot use host-only routes.
- [ ] Confirm an approved host can manage only their own properties, rooms, bookings, payouts and analytics.
- [ ] Confirm a guest cannot access host/admin routes and platform admin has no host listing/payout functions.
- [ ] Test suspension/closure revokes refresh tokens.

## Properties, images and inventory

- [ ] Create a property with general property photos and multiple room types.
- [ ] Test each room's price, nightly/yearly period, occupancy, available quantity, separate images and amenities.
- [ ] Confirm public image URLs load from Supabase Storage.
- [ ] Confirm unauthenticated upload attempts and uploads by guests are rejected.
- [ ] Test invalid MIME types and files larger than 5 MB.
- [ ] Test overlapping booking attempts from separate devices; inventory must never oversell.
- [ ] Confirm expired holds release inventory correctly.
- [ ] Confirm annual pricing is at least 365 days and billed in full 365-day blocks (current business assumption; approve policy before launch).

## Maps and geocoding

- [ ] Verify visible `© OpenStreetMap contributors` attribution in every map view.
- [ ] Confirm Nominatim searches only occur after an explicit user action.
- [ ] Confirm the 1.1-second per-process throttle and cache are functioning.
- [ ] Keep a valid User-Agent/contact email and follow the public tile/geocoding policies.
- [ ] Do not use the public Nominatim service for live autocomplete or bulk requests.
- [ ] Reassess map/geocoding provider before traffic grows beyond low-volume testing.

## Budget-mode account and operational features

- [ ] Confirm in-app notifications are stored and marked read correctly.
- [ ] Confirm remote push is disabled unless `PUSH_NOTIFICATIONS_ENABLED` and `EXPO_PUBLIC_ENABLE_PUSH` are intentionally changed.
- [ ] Confirm MoMo payout account numbers are encrypted at rest and only masked digits are returned to the app.
- [ ] Confirm payout requests are rejected while `PAYMENT_MODE=disabled`.
- [ ] Confirm payment initialization is rejected while `PAYMENT_MODE=disabled`; the app/API must not pretend a booking is paid.
- [ ] Confirm no production email flow is enabled while `EMAIL_MODE=console`.

## Before public launch / real money

- [ ] Deploy Express to a reliable HTTPS host. A local PC API is development-only.
- [ ] Configure a real transactional email delivery channel and test actual delivery/recovery.
- [ ] Choose a payment provider, approve transaction charges, and complete test/live-mode reviews.
- [ ] Implement and verify payment webhooks, idempotency, refunds and reconciliation before accepting payments.
- [ ] Implement provider verification and audit for MoMo payout accounts and transfers.
- [ ] Configure device push credentials if push is required.
- [ ] Review Supabase Free quotas, inactivity pause and backup/restore needs; upgrade only when budget is approved.
- [ ] Review OSM/Nominatim public service policies and move to dedicated/self-hosted services if required by load or terms.
- [ ] Configure HTTPS, CORS, monitoring, error tracking, rate limits, database backups and restore drills.
- [ ] Publish terms, privacy policy, host KYC/verification rules, cancellation/refund policy and support contacts.
- [ ] Have the payment, privacy and local legal workflows reviewed before onboarding customers.
