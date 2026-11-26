# BookInn Mobile — Continuation Notes

Attach the latest `BookInn-Mobile-Expo.zip` and continue from this document in a new chat.

## Project

- Expo SDK 58, React Native 0.88.1, React 19.3 and TypeScript 6.
- Node.js 22.13+ is required.
- Entry: `index.ts` → `App.tsx`.
- Shared UI: `src/components/UI.tsx`.
- Guest screens: `src/screens/GuestScreens.tsx`.
- Host/Admin screens: `src/screens/HostScreens.tsx`.
- Demo property data: `src/data.ts`.
- Local auth boundary: `src/services/auth.ts`.
- API placeholder: `src/services/api.ts`.

## Latest implemented UI/behavior changes

### Guest

- Sticky home header keeps greeting, search and category filters visible while the feed scrolls.
- The bell has no white rounded background and displays unread count. Count starts at zero and due review requests add to it.
- Removed “Explore by stay type”.
- Search screen displays an illustrative map behind a rounded-top bottom results sheet.
- Filters include type chips, min/max price, visual range bars, rating selection and amenity icons.
- Property details keep the Book now action fixed at the bottom; Reviews → See all opens Testimonials & Reviews.
- Booking calendar starts at the current month, can move to future months, disables past days and supports two-tap check-in/check-out selection with a green stay interval.
- Price estimate and Continue are in a fixed bottom sheet.
- Confirm Booking keeps the payment selector; success is a modal overlay on the same screen.
- Ticket has a QR sample image, downloadable/exportable PDF action and no Rate this property control.
- Review entry is accessible only from a notification created once a booked stay's checkout date has passed.

### Host/Admin

- Host dashboard hamburger opens an animated left drawer with Dashboard, Insights, Messages, My listings; Help and Settings at the bottom.
- Dashboard design retains BookInn logo, KPI cards, revenue chart, Activities and New Listing action.
- Host bottom tabs: Dashboard, Insights, Messages, Listings, Profile.
- Messages are shown as elevated rounded contact cards; create-listing field/icon structure from the supplied HostScreens source has been retained.
- Insights filters per listing and shows revenue, booking counts/statuses and booking history with booked-on/check-in/check-out dates, guest and amount.
- Profile includes editable local demo profile data, email-code password-change sequence and MTN MoMo/Telecel Cash/AT Money payout details.
- Guest route navigation blocks host/admin routes for accounts without approved host access. Host approval is represented by trusted account metadata in the demo auth helper; production must enforce it server-side.

## Demo accounts

- Guest: `guest@bookinn.demo` / `password123`
- Approved host: `host@bookinn.demo` / `password123` (opens guest view first; switch from Profile)
- Admin: `admin@bookinn.demo` / `password123`
- Password-change demo code: `246810`

All are local-only examples; no real user records or emails are used.

## What is not complete / production dependencies

- No live backend integration, account persistence, real password email delivery, secure auth, or server authorization.
- No live payment processor or payment reconciliation/webhooks.
- No live map/geocoding tiles.
- Ticket QR is sample data, not a signed booking token.
- Analytics and inbox rows are example records; no live message transport or real booking analytics.
- MoMo payout preferences are a local form, not connected to a wallet/payment provider.
- Full npm install, `expo-doctor`, `tsc` typecheck and device runtime testing could not be completed due npm registry timeout from this environment.

## Run locally

```bash
npm install
npx expo install --fix
npx expo-doctor
npm run typecheck
npx expo start --lan
```

Use current Expo Go from the App Store / Google Play, matching SDK 58. Expo's SDK reference: https://docs.expo.dev/versions/v58.0.0/.

## Next task for a new chat

"Continue the BookInn Mobile Expo SDK 58 project attached. Preserve the current UI and route architecture. First inspect all files and run a full TypeScript/Expo dependency check. Then connect the guest and host flows to the real BookInn backend. I will provide the backend base URL/API docs or backend source. Implement server-verified auth and host approval, property APIs, bookings, payment flow and callbacks, persisted bookings, post-checkout review notifications, real messages, map/geocoding, signed QR tickets and Mobile Money payouts. Keep responsive behavior, test on Android and iPhone Expo Go, and give me a cumulative ZIP with exact run steps."

## Most recent refinement

- Host listing status chips now filter the visible listing cards.
- Message threads now use unique IDs so duplicate display names open the correct conversation.
- The original supplied `CreateListingScreen` function body was retained unchanged and verified against the attached source.
- Static source parsing, local import/asset resolution and focused demo/auth/search/booking smoke tests passed. Full SDK typecheck/build and device verification still require local npm installation.
