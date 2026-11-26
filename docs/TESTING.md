# BookInn Mobile — Device & Responsive Test Checklist

Run this after installation on your computer. The generator workspace did not complete `npm install` or run the app on physical devices.

## Setup checks

- [ ] Node.js is 22.13 or later.
- [ ] `npm install` completes.
- [ ] `npx expo install --fix` aligns SDK 58 packages.
- [ ] `npx expo-doctor` reports no dependency/configuration errors.
- [ ] `npm run typecheck` passes.
- [ ] `npx expo start --lan` starts Metro.

## Guest flow

- [ ] Onboarding → Sign in → Sign up → forgot password.
- [ ] Guest sign-in accepts `guest@bookinn.demo` / `password123`.
- [ ] Invalid demo password is rejected.
- [ ] Home greeting/search/category row remains sticky while scrolling.
- [ ] Notification count is not shown when there are no unread items.
- [ ] “Explore by stay type” is absent.
- [ ] Search has a location/map preview with the rounded results sheet over it.
- [ ] Filters update the actual property results.
- [ ] Property details Book now bar stays visible while the content scrolls.
- [ ] Reviews → See all opens Testimonials & Reviews.
- [ ] Review form is blocked until a booked stay's checkout date has passed.
- [ ] Booking calendar can navigate future months, cannot select past dates, supports both check-in and check-out, and highlights the range.
- [ ] Booking estimate and Continue remain at the bottom.
- [ ] Confirm-booking payment options can be changed.
- [ ] Payment success appears as a modal on the confirm page; Cancel closes only the modal.
- [ ] View ticket opens the ticket page and Download exports/shares the PDF.
- [ ] Ticket screen does not show a rate/review action.

## Host flow

- [ ] Guest account cannot open host/admin routes.
- [ ] Approved demo host (`host@bookinn.demo`) can switch to Host dashboard from Profile.
- [ ] Tap hamburger; drawer animates in from the left.
- [ ] Drawer lists Dashboard, Insights, Messages, My listings, then Help and Settings at the bottom.
- [ ] Host bottom tabs include Dashboard, Insights, Messages, Listings and Profile.
- [ ] Dashboard metrics/chart/activity arrangement is consistent with supplied reference.
- [ ] Messages rows render as rounded elevated contact cards and open chat.
- [ ] Create Listing keeps original field labels and icons; photo picker can add/remove selected images.
- [ ] Insights can switch between listings and displays per-listing booking date, check-in, check-out, status and value.
- [ ] Host Profile supports editable fields, email code step, new password step and MoMo network/account details.

## Admin access

- [ ] Only the demo admin account opens the admin dashboard.
- [ ] Admin approval, user and booking views are reachable.
- [ ] Normal guest cannot access admin routes by tapping or changing local screen state.

## Device sizes

- [ ] Small Android/iPhone width (320–360 logical px): no horizontal overflow.
- [ ] Common phone width (375–430 logical px): bottom tabs and forms fit.
- [ ] iPhone notch / home indicator spacing is correct.
- [ ] Keyboard does not hide primary actions on sign-in, filters, chat and listing forms.
- [ ] Tablet width remains centred and readable.
- [ ] Check both iOS and Android photo picker and PDF export behavior.

## Not production-ready until

- [ ] Real authentication and server-side role authorization are connected.
- [ ] Booking data, inventory and host analytics come from APIs.
- [ ] Payment provider and server-side payment confirmation are integrated.
- [ ] Email verification code uses real one-time tokens with expiry and rate limits.
- [ ] Mobile Money payout details are securely stored and validated by server/provider.
- [ ] Ticket QR is generated from a signed booking credential.
- [ ] Live maps, push notifications and messaging backend are connected.

## Checks completed in the build workspace for this revision

- [x] All 12 TypeScript/TSX source files parsed with zero syntax diagnostics.
- [x] All relative TypeScript imports resolved to existing source files.
- [x] All statically required local image assets were found.
- [x] Demo sign-in smoke checks passed for guest, approved host, admin and incorrect password.
- [x] Search filtering, date-night calculation and booking total smoke checks passed.
- [x] The supplied CreateListingScreen implementation was compared against the revised project and is unchanged.
- [ ] Full TypeScript typecheck using the project TypeScript version 6 (dependencies unavailable in the build workspace).
- [ ] Expo bundling, Expo Doctor and physical-device testing on Android/iOS (npm registry connection timed out in the build workspace).

The source parser/smoke checks do not substitute for the full TypeScript, Expo and device tests above.
