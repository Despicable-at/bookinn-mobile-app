# BookInn Mobile

An Expo + React Native + TypeScript mobile app prototype based on the BookInn UI references. It is a separate mobile project and does not replace the existing React website.

## Stack

- Expo SDK 58 (the current Expo Go App Store release supports SDK 58)
- React Native 0.88.1 and React 19.3
- TypeScript 6
- Expo Image Picker, Print and Sharing for property photos and ticket PDF export
- Local state navigation so the prototype can be opened in Expo Go without a separate navigation package

Expo SDK 58 targets React Native 0.88 and React 19.3. Use Node.js 22.13 or later. See the Expo SDK 58 reference: https://docs.expo.dev/versions/v58.0.0/.

## Run in VS Code and Expo Go

1. Extract the ZIP.
2. Open the `BookInn-Mobile-Expo` folder in VS Code.
3. Check Node.js:

   ```bash
   node -v
   ```

   Use Node.js 22.13 or later.

4. Install JavaScript packages:

   ```bash
   npm install
   npx expo install --fix
   ```

5. Check the project:

   ```bash
   npx expo-doctor
   npm run typecheck
   ```

6. Start the development server:

   ```bash
   npx expo start --lan
   ```

7. Update Expo Go on your phone to the current store version, connect your phone and computer to the same Wi-Fi network, and scan the QR code. If LAN discovery is blocked, try `npx expo start --tunnel`.

## Demo access

The sign-in screen starts with a demo email and password already filled in:

- Email: `guest@bookinn.demo`
- Password: `password123`

The local demo chooses permissions from the account email and checks the demo password:

- `guest@bookinn.demo` opens the guest app.
- `host@bookinn.demo` opens the guest app with an approved-host switch inside Profile.
- `admin@bookinn.demo` opens the admin dashboard.
- Password for all three local demo accounts: `password123`.

The local demo is not connected to the website's authentication/database. In production, the backend must return the user's verified role and host approval state; the mobile client must never grant those privileges based on an editable UI selector.

## Included screens and flows

### Guest

- Onboarding, sign in, create account and forgot password
- Home with sticky greeting/search/filter header, notification count and no “Explore by stay type” section
- Search results layered as a rounded results sheet over an illustrative map
- Filters with property type, price range, rating and amenity controls
- Property details with a sticky Book now bar, gallery, location preview and testimonials
- Selectable check-in/check-out calendar, month navigation, past-date blocking and highlighted stay range
- Confirm-booking page with selectable payment methods and a payment-success modal
- Ticket page with QR graphic and PDF export/share action (Download ticket)
- Testimonials list and checkout-gated review requests in notifications
- Bookmarks, guest bookings, profile, personal details, settings, payment methods and help

### Host / Admin

- Original-style dashboard with hamburger drawer sliding in from the left
- Drawer destinations: Dashboard, Insights, Messages and My listings; Help and Settings remain at the bottom
- Host tabs: Dashboard, Insights, Messages, Listings and Profile
- Messages list with elevated contact cards and a conversation view
- Original create-listing layout and icon arrangement with device photo picker
- Listing-specific analytics, revenue, status totals and booking history (booking date, check-in, checkout, guest and value)
- Host Profile controls, email-code password-change demo and Ghana Mobile Money payout preferences
- Admin overview, approvals, users and booking oversight

## Prototype boundaries

- Authentication is local demo behavior, not live BookInn authentication.
- Booking, payment, host data, reviews, notifications and messages use sample/local state; no real payment is charged.
- The ticket QR is a sample code and must be replaced by a signed, server-generated booking token before production.
- The location/map display is illustrative; no live map tiles or geocoding service is connected.
- Host profile, password and MoMo changes are local demo state; email delivery, password update and payout validation require backend endpoints.
- Booking history/analytics are demo records, not data from a live booking database.
- App state is not persisted after the app is reloaded.
- npm installation and Expo Go runtime/device testing could not be completed in the generation environment because the npm registry connection timed out. TypeScript/TSX transpilation and source asset/import checks were run; complete the steps above locally.

## Next production integration

Provide the BookInn backend base URL and API documentation/project. The next step is to replace local demo auth and sample arrays with authenticated API calls, secure token storage, server-verified host access, persistent booking data, payment webhooks, verified reviews, push notifications, live messaging, map/geocoding and a real ticket QR credential.
