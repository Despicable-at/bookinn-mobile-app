CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN CREATE TYPE user_role AS ENUM ('guest', 'host', 'admin'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE account_state AS ENUM ('active', 'invited', 'suspended', 'closed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE application_state AS ENUM ('pending', 'approved', 'rejected', 'withdrawn'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE property_state AS ENUM ('draft', 'pending_review', 'published', 'rejected', 'archived'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE property_kind AS ENUM ('apartment', 'hotel', 'hostel', 'guest_house'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE room_price_period AS ENUM ('night', 'year'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE booking_state AS ENUM ('pending_payment', 'confirmed', 'checked_in', 'completed', 'cancelled', 'expired', 'refunded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payment_state AS ENUM ('initialized', 'pending', 'success', 'failed', 'abandoned', 'reversed', 'refunded'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE review_state AS ENUM ('pending', 'published', 'hidden', 'rejected'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE payout_state AS ENUM ('pending', 'processing', 'success', 'failed', 'reversed'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name varchar(140) NOT NULL,
  email varchar(254) NOT NULL,
  email_normalized varchar(254) GENERATED ALWAYS AS (lower(email)) STORED,
  phone varchar(30),
  password_hash text NOT NULL,
  role user_role NOT NULL DEFAULT 'guest',
  account_state account_state NOT NULL DEFAULT 'active',
  email_verified_at timestamptz,
  host_approved_at timestamptz,
  must_change_password boolean NOT NULL DEFAULT false,
  avatar_url text,
  date_of_birth date,
  preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_name_nonempty CHECK (length(trim(full_name)) > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email_normalized);
CREATE INDEX IF NOT EXISTS users_role_state_idx ON users(role, account_state);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  replaced_by uuid REFERENCES refresh_tokens(id),
  user_agent text,
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens(user_id, expires_at);

CREATE TABLE IF NOT EXISTS email_verification_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  email varchar(254) NOT NULL,
  purpose varchar(40) NOT NULL CHECK (purpose IN ('verify_email', 'password_reset', 'change_password', 'host_activation')),
  code_hash char(64) NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  attempts smallint NOT NULL DEFAULT 0,
  max_attempts smallint NOT NULL DEFAULT 5,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_codes_lookup_idx ON email_verification_codes(email, purpose, created_at DESC);

CREATE TABLE IF NOT EXISTS host_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_reference varchar(32) NOT NULL UNIQUE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  applicant_name varchar(140) NOT NULL,
  applicant_email varchar(254) NOT NULL,
  applicant_email_normalized varchar(254) GENERATED ALWAYS AS (lower(applicant_email)) STORED,
  phone varchar(30) NOT NULL,
  business_name varchar(180) NOT NULL,
  property_types text[] NOT NULL DEFAULT '{}',
  business_address text,
  website_url text,
  notes text,
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  status application_state NOT NULL DEFAULT 'pending',
  decision_note text,
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS host_applications_status_date_idx ON host_applications(status, created_at DESC);
CREATE INDEX IF NOT EXISTS host_applications_email_idx ON host_applications(applicant_email_normalized);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_host_application_per_email ON host_applications(applicant_email_normalized) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS properties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name varchar(180) NOT NULL,
  property_type property_kind NOT NULL,
  description text NOT NULL DEFAULT '',
  address text NOT NULL,
  area varchar(140),
  city varchar(120) NOT NULL,
  region varchar(120) NOT NULL,
  country_code char(2) NOT NULL DEFAULT 'GH',
  latitude numeric(10,7),
  longitude numeric(10,7),
  google_place_id varchar(255),
  general_bathrooms integer,
  floor_area_sqm numeric(10,2),
  status property_state NOT NULL DEFAULT 'draft',
  rejection_reason text,
  submitted_at timestamptz,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  rating_average numeric(3,2) NOT NULL DEFAULT 0,
  rating_count integer NOT NULL DEFAULT 0,
  featured boolean NOT NULL DEFAULT false,
  house_rules jsonb NOT NULL DEFAULT '[]'::jsonb,
  check_in_instructions text,
  cancellation_policy text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT properties_location_range CHECK ((latitude IS NULL OR latitude BETWEEN -90 AND 90) AND (longitude IS NULL OR longitude BETWEEN -180 AND 180)),
  CONSTRAINT properties_rating_range CHECK (rating_average BETWEEN 0 AND 5 AND rating_count >= 0),
  CONSTRAINT properties_name_nonempty CHECK (length(trim(name)) > 0)
);
CREATE INDEX IF NOT EXISTS properties_public_search_idx ON properties(status, property_type, city, region);
CREATE INDEX IF NOT EXISTS properties_host_idx ON properties(host_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS properties_coords_idx ON properties(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL;

CREATE TABLE IF NOT EXISTS property_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  storage_public_id text,
  alt_text varchar(200),
  sort_order integer NOT NULL DEFAULT 0,
  is_cover boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS property_images_property_idx ON property_images(property_id, sort_order);
CREATE UNIQUE INDEX IF NOT EXISTS property_single_cover_idx ON property_images(property_id) WHERE is_cover = true;

CREATE TABLE IF NOT EXISTS property_amenities (
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  amenity varchar(90) NOT NULL,
  PRIMARY KEY (property_id, amenity)
);

CREATE TABLE IF NOT EXISTS room_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name varchar(140) NOT NULL,
  description text NOT NULL DEFAULT '',
  capacity integer,
  price numeric(12,2) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'GHS',
  price_period room_price_period NOT NULL DEFAULT 'night',
  available_units integer NOT NULL DEFAULT 1,
  unit_label varchar(40) NOT NULL DEFAULT 'room',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT room_types_price_positive CHECK (price > 0),
  CONSTRAINT room_types_units_positive CHECK (available_units >= 0),
  CONSTRAINT room_types_capacity_positive CHECK (capacity IS NULL OR capacity > 0),
  CONSTRAINT room_types_currency_ghs CHECK (currency = 'GHS'),
  CONSTRAINT room_types_name_nonempty CHECK (length(trim(name)) > 0)
);
CREATE INDEX IF NOT EXISTS room_types_property_idx ON room_types(property_id, is_active);

CREATE TABLE IF NOT EXISTS room_type_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_type_id uuid NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,
  image_url text NOT NULL,
  storage_public_id text,
  alt_text varchar(200),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS room_type_images_idx ON room_type_images(room_type_id, sort_order);

CREATE TABLE IF NOT EXISTS room_type_amenities (
  room_type_id uuid NOT NULL REFERENCES room_types(id) ON DELETE CASCADE,
  amenity varchar(90) NOT NULL,
  PRIMARY KEY (room_type_id, amenity)
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_reference varchar(40) NOT NULL UNIQUE,
  guest_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  host_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  room_type_id uuid NOT NULL REFERENCES room_types(id) ON DELETE RESTRICT,
  property_name_snapshot varchar(180) NOT NULL,
  room_type_name_snapshot varchar(140) NOT NULL,
  guest_name_snapshot varchar(140) NOT NULL,
  guest_email_snapshot varchar(254) NOT NULL,
  check_in date NOT NULL,
  check_out date NOT NULL,
  guests integer NOT NULL DEFAULT 1,
  units integer NOT NULL DEFAULT 1,
  price_each_snapshot numeric(12,2) NOT NULL,
  price_period room_price_period NOT NULL,
  billing_units integer NOT NULL,
  duration_days integer NOT NULL,
  accommodation_subtotal numeric(12,2) NOT NULL,
  platform_fee numeric(12,2) NOT NULL DEFAULT 0,
  total_amount numeric(12,2) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'GHS',
  payment_method varchar(40),
  status booking_state NOT NULL DEFAULT 'pending_payment',
  hold_expires_at timestamptz,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  ticket_token_hash char(64),
  ticket_scanned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT bookings_dates_valid CHECK (check_out > check_in),
  CONSTRAINT bookings_counts_valid CHECK (guests > 0 AND units > 0 AND duration_days > 0 AND billing_units > 0),
  CONSTRAINT bookings_amounts_valid CHECK (price_each_snapshot > 0 AND accommodation_subtotal >= 0 AND platform_fee >= 0 AND total_amount >= accommodation_subtotal),
  CONSTRAINT bookings_currency_ghs CHECK (currency = 'GHS')
);
CREATE INDEX IF NOT EXISTS bookings_guest_idx ON bookings(guest_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_host_idx ON bookings(host_id, created_at DESC);
CREATE INDEX IF NOT EXISTS bookings_property_idx ON bookings(property_id, check_in, check_out, status);
CREATE INDEX IF NOT EXISTS bookings_room_availability_idx ON bookings(room_type_id, check_in, check_out, status);
CREATE INDEX IF NOT EXISTS bookings_status_hold_idx ON bookings(status, hold_expires_at);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  provider varchar(30) NOT NULL DEFAULT 'paystack',
  provider_reference varchar(100),
  reference varchar(100) NOT NULL UNIQUE,
  amount numeric(12,2) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'GHS',
  method varchar(40) NOT NULL,
  status payment_state NOT NULL DEFAULT 'initialized',
  authorization_url text,
  provider_transaction_id varchar(100),
  provider_response jsonb NOT NULL DEFAULT '{}'::jsonb,
  paid_at timestamptz,
  failed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_amount_positive CHECK (amount > 0),
  CONSTRAINT payments_currency_ghs CHECK (currency = 'GHS')
);
CREATE INDEX IF NOT EXISTS payments_booking_idx ON payments(booking_id, created_at DESC);
-- Only one charge may be pending or successful for a booking at a time.
CREATE UNIQUE INDEX IF NOT EXISTS payments_one_active_per_booking_idx ON payments(booking_id) WHERE status IN ('initialized','pending','success');
CREATE INDEX IF NOT EXISTS payments_provider_ref_idx ON payments(provider, provider_reference);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider varchar(30) NOT NULL,
  event_id varchar(180),
  event_type varchar(100) NOT NULL,
  payload jsonb NOT NULL,
  signature_verified boolean NOT NULL DEFAULT false,
  processed_at timestamptz,
  processing_error text,
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS payment_webhook_idempotency_idx ON payment_webhook_events(provider, event_id) WHERE event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE RESTRICT,
  provider_reference varchar(100),
  amount numeric(12,2) NOT NULL,
  reason text,
  status varchar(30) NOT NULL DEFAULT 'pending',
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT refunds_amount_positive CHECK (amount > 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS refunds_one_per_payment_idx ON refunds(payment_id);
CREATE UNIQUE INDEX IF NOT EXISTS refunds_provider_reference_idx ON refunds(provider_reference) WHERE provider_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS payout_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  payout_type varchar(30) NOT NULL CHECK (payout_type IN ('mobile_money', 'bank')),
  account_name varchar(140) NOT NULL,
  network_code varchar(30),
  account_number_encrypted text NOT NULL,
  account_number_last4 varchar(4) NOT NULL,
  provider_recipient_code varchar(100),
  verified_at timestamptz,
  is_primary boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payout_accounts_host_idx ON payout_accounts(host_id, is_active, is_primary);
CREATE UNIQUE INDEX IF NOT EXISTS payout_primary_per_host_idx ON payout_accounts(host_id) WHERE is_primary = true AND is_active = true;

CREATE TABLE IF NOT EXISTS host_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  payout_account_id uuid NOT NULL REFERENCES payout_accounts(id) ON DELETE RESTRICT,
  amount numeric(12,2) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'GHS',
  provider_reference varchar(100) UNIQUE,
  provider_transfer_code varchar(100),
  status payout_state NOT NULL DEFAULT 'pending',
  narration text,
  failure_reason text,
  initiated_by uuid REFERENCES users(id),
  processed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT host_payout_amount_positive CHECK (amount > 0),
  CONSTRAINT host_payout_currency_ghs CHECK (currency = 'GHS')
);
CREATE INDEX IF NOT EXISTS host_payouts_host_idx ON host_payouts(host_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  booking_id uuid REFERENCES bookings(id) ON DELETE RESTRICT,
  payout_id uuid REFERENCES host_payouts(id) ON DELETE RESTRICT,
  entry_type varchar(40) NOT NULL CHECK (entry_type IN ('booking_credit', 'platform_fee', 'refund_debit', 'payout_debit', 'adjustment')),
  amount numeric(12,2) NOT NULL,
  currency char(3) NOT NULL DEFAULT 'GHS',
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ledger_host_date_idx ON ledger_entries(host_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS ledger_refund_debit_booking_idx ON ledger_entries(booking_id) WHERE entry_type = 'refund_debit';
CREATE UNIQUE INDEX IF NOT EXISTS ledger_refund_fee_reversal_booking_idx ON ledger_entries(booking_id) WHERE entry_type = 'adjustment' AND description = 'Refund reversal of platform fee';

CREATE TABLE IF NOT EXISTS reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE RESTRICT,
  property_id uuid NOT NULL REFERENCES properties(id) ON DELETE RESTRICT,
  room_type_id uuid REFERENCES room_types(id) ON DELETE SET NULL,
  guest_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title varchar(140),
  body text NOT NULL,
  status review_state NOT NULL DEFAULT 'published',
  host_reply text,
  host_replied_at timestamptz,
  moderated_by uuid REFERENCES users(id),
  moderated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_property_idx ON reviews(property_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid REFERENCES properties(id) ON DELETE SET NULL,
  booking_id uuid REFERENCES bookings(id) ON DELETE SET NULL,
  subject varchar(180),
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS conversation_participants (
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_at timestamptz,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX IF NOT EXISTS conversation_participants_user_idx ON conversation_participants(user_id, joined_at DESC);
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body text NOT NULL,
  attachment_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  CONSTRAINT messages_body_nonempty CHECK (length(trim(body)) > 0 OR attachment_url IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS messages_conversation_date_idx ON messages(conversation_id, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category varchar(50) NOT NULL,
  title varchar(180) NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON notifications(user_id, created_at DESC) WHERE read_at IS NULL;
CREATE TABLE IF NOT EXISTS push_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expo_push_token text NOT NULL UNIQUE,
  device_platform varchar(20),
  device_name varchar(120),
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_devices_user_idx ON push_devices(user_id, is_active);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action varchar(100) NOT NULL,
  entity_type varchar(60) NOT NULL,
  entity_id uuid,
  ip_address inet,
  user_agent text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_logs_date_idx ON audit_logs(created_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['users','host_applications','properties','room_types','bookings','payments','refunds','payout_accounts','host_payouts','reviews'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I_set_updated_at ON %I', t, t);
    EXECUTE format('CREATE TRIGGER %I_set_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END $$;


-- BookInn's current Express API owns authorization and database access.
-- Enable RLS on every public table with no client policies. This deliberately
-- prevents anon/authenticated Data API access while the Express API connects
-- with the server-side database role. Do not expose DATABASE_URL to the app.
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'refresh_tokens', 'email_verification_codes', 'host_applications',
    'properties', 'property_images', 'property_amenities', 'room_types',
    'room_type_images', 'room_type_amenities', 'bookmarks', 'bookings',
    'payments', 'payment_webhook_events', 'refunds', 'payout_accounts',
    'host_payouts', 'ledger_entries', 'reviews', 'conversations',
    'conversation_participants', 'messages', 'notifications', 'push_devices',
    'audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
  END LOOP;
END $$;

-- Free-tier media storage. Public reads are intentional for published listing
-- and room photos. Uploads are proxied through the authenticated Express API
-- using the server-only Supabase service_role key; clients get no write policy.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'bookinn-media',
  'bookinn-media',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

COMMENT ON TABLE public.users IS 'BookInn application accounts. Passwords are handled by the private Express API; never expose this table through a client key.';
COMMENT ON TABLE public.bookings IS 'Booking ledger. Availability and payment state transitions must go through the Express API.';
