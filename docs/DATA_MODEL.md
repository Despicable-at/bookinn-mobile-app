# BookInn PostgreSQL Data Model

The initial versioned migration is `backend/db/migrations/001_initial_schema.sql`. It uses UUID identifiers, PostgreSQL enums, foreign keys, check constraints, unique indexes, and timestamp triggers.

## Identity and access

- `users`: guest, host and platform admin accounts; normalized email uniqueness; email verification; account state; host approval timestamp; password hash; profile and preferences.
- `refresh_tokens`: hashed refresh tokens, expiry, revocation and replacement chain.
- `email_verification_codes`: hashed one-time verification, password reset, password change and host-activation codes with expiry/attempt count.
- `host_applications`: public website applications; applicant/business/contact/documents; pending/approved/rejected state; decision admin and timestamp.
- `audit_logs`: administrative and sensitive state changes.

## Properties and inventory

- `properties`: the parent listing owned by one host. Contains category, location/coordinates/Google Place ID, description, policy and publication status.
- `property_images`: general property gallery/cover.
- `property_amenities`: property-wide amenities.
- `room_types`: individually bookable room/suite/unit option, capacity, GHS price, `night`/`year` price period, available units and active state.
- `room_type_images`: room-specific image gallery.
- `room_type_amenities`: room-specific amenities.
- `bookmarks`: guest-to-property saved relation.

A property may have multiple room types. A booking references exactly one room type; its price, period, name, property name and guest information are snapshotted so later listing edits do not rewrite historical reservations.

## Bookings and money

- `bookings`: guest, host, property and room type; date range, occupancy, units, price snapshot, fee, total, hold expiry, state, ticket token hash and check-in/checkout timestamps.
- `payments`: Payment reference, GHS amount, method, provider state, authorization URL and payment timestamps. Online payments are disabled in the current budget configuration.
- `payment_webhook_events`: unique provider event IDs, raw JSON payload and processed timestamp for retry/idempotency.
- `refunds`: provider reference, payment/booking link, amount, reason and status (including manual review).
- `payout_accounts`: host Mobile Money recipient; encrypted account number and last four digits only for display.
- `host_payouts`: transfer request/provider reference/state.
- `ledger_entries`: gross host booking credit, platform fee debit, refund reversal, payout debit and adjustments.

Important constraints include one active payment per booking, one refund per payment, unique ticket/booking references, positive prices/units and valid date ranges.

## Guest engagement

- `reviews`: unique per booking and linked to the guest/property/room type; host response; moderation state.
- `conversations`, `conversation_participants`, `messages`: guest-host conversations linked to property or booking; per-user read marker.
- `notifications`: persistent in-app notification feed and unread state.
- `push_devices`: registered Expo push tokens mapped to user and platform.

## Enum values

- `user_role`: `guest`, `host`, `admin`
- `account_state`: `active`, `invited`, `suspended`, `closed`
- `application_state`: `pending`, `approved`, `rejected`, `withdrawn`
- `property_state`: `draft`, `pending_review`, `published`, `rejected`, `archived`
- `property_kind`: `apartment`, `hotel`, `hostel`, `guest_house`
- `room_price_period`: `night`, `year`
- `booking_state`: `pending_payment`, `confirmed`, `checked_in`, `completed`, `cancelled`, `expired`, `refunded`
- `payment_state`: `initialized`, `pending`, `success`, `failed`, `abandoned`, `reversed`, `refunded`
- `review_state`: `pending`, `published`, `hidden`, `rejected`
- `payout_state`: `pending`, `processing`, `success`, `failed`, `reversed`

## Inventory rule

The mobile app may display remaining units, but the API is authoritative. It locks the selected `room_types` row during booking creation and checks overlapping confirmed, checked-in, and unexpired pending-payment bookings. A booking hold expires after `BOOKING_HOLD_MINUTES`. Never make inventory decisions only on the client.

## Backups and schema evolution

Do not edit an already-applied migration. Add a new numbered SQL migration instead; the migration runner verifies SHA-256 checksums and will stop if a migration that was already applied has changed. Back up production PostgreSQL regularly and verify restoration.
