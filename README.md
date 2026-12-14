# ExpressWheels

A React/Vite car-rental marketplace for India, with an Express API, MongoDB inventory and booking persistence, host listings, Razorpay checkout, and manually reviewed UPI QR payments.

## Local setup (Windows PowerShell)

Requirements: Node.js 20+, MongoDB 8+, and Docker Desktop (for the included local replica set).

1. Start MongoDB from the repository root:

   ```powershell
   Set-Location .\server
   docker compose up -d
   Copy-Item .env.example .env
   ```

2. While in the `server` directory, edit `.env`. Set a unique `JWT_SECRET` of at least 32 characters. Add Razorpay test credentials to enable Razorpay checkout; without them, Razorpay payment attempts fail safely and release the booking hold. UPI QR payments can be used without Razorpay credentials.
3. In the `server` directory, install, seed starter inventory, and run the API:

   ```powershell
   npm install
   npm run seed
   npm run dev
   ```

4. In a second terminal from the repository root, run the web app:

   ```powershell
   Set-Location .\client
   npm install
   npm run dev
   ```

Vite proxies `/api` to `http://localhost:5000`. MongoDB must run as a replica set because booking reservations use transactions. On startup, the API migrates legacy daily reservations into interval-based holds and removes the previous car/day unique index.

## Interface and motion

- The interface uses a charcoal and lime palette, with shared design tokens in `client/src/tokens.css`.
- Section reveals, the intro progress ring, and card/hero depth effects use React Spring. The intro stays as an overlay so page content remains rendered.
- Reduced-motion preferences are respected; section content appears immediately and hover tilt is disabled.

## Rentals, accounts, and pickup locations

- Rent by the day (1–30 days) or by the hour (1–23 billed hours). Hourly pricing is the daily rate divided by 24, rounded up to the next paise for each started hour. All renter-entered times are interpreted as India Standard Time.
- Car search includes listings from every operating city; the selected city prioritizes matching pickup locations instead of filtering other cities out. Pickup location is shown in car details, not on the search card. Availability conflicts apply to the individual car listing, so separate cars of the same model can be booked for overlapping dates.
- Hosts choose the exact pickup pin on the listing map. Older seeded listings without coordinates show an approximate city-center map until the host updates the listing.
- Customers can update their profile and optional HTTPS avatar under **My account**, change their password, view booking history, and request cancellations.
- Reviews require a confirmed, paid rental whose return time has passed. Customers may leave one review for each completed rental.
- Cancelling an unpaid reservation releases its hold immediately. Paid cancellations are requests: the host must handle any refund outside the app, then explicitly record that it was handled before availability is released. ExpressWheels does not issue refunds automatically.
- Customers can remove cancelled or failed entries from their personal booking history; the server retains the records for payment and booking audits. Unpaid pending bookings can be cancelled from **My bookings**.
- Pickup maps use OpenStreetMap tiles and attribution; map tiles require an internet connection.

## Razorpay configuration

Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `server\.env`. Configure the Razorpay webhook URL as `/api/v1/payments/webhook` and subscribe to `payment.captured`. Use test keys during development. The client never receives the key secret; the API verifies signatures and the captured amount before confirming a booking.

## UPI QR payments

Customers can choose the provided static UPI QR at checkout, pay the exact displayed amount, and submit their UPI transaction reference. On Android, the payment button opens a generic UPI intent so the device can offer installed UPI apps; if a default app is saved, the device may open it directly. These payments are not verified automatically: an admin must confirm receipt in the payment account before confirming the booking. Submitted payment holds expire after one hour; an expired hold cannot be confirmed, and any received payment must be refunded if the dates are no longer held. The QR currently pays directly to the named UPI account, so verify the recipient and operational/legal suitability before accepting real customer payments.

## Verification

From `server`:

```powershell
npm test
npm audit
```

From `client`:

```powershell
npm run lint
npm run build
```

## Production readiness

This is a full-stack marketplace foundation, but it is not ready to accept real customers until launch-specific requirements are configured and tested. Use HTTPS, production MongoDB replica-set infrastructure, same-site frontend/API hosting, production Razorpay keys/webhooks, backups and monitoring, support operations, and verified host/vehicle onboarding. Add applicable tax, insurance, deposit, identity/licence verification, refund/cancellation, privacy, and consumer-policy workflows. Paid booking cancellations currently require support; refunds are not automatic.
