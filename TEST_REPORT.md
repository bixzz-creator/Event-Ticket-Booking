# EventHub test report

This report records results that were actually run. It does not treat untested behavior as verified.

The latest complete automated run is commit `d4e6b57`, now on `main` as merge `e77c8d7`. Coverage percentages in this report are from the earlier complete run at `f0625f4`. They were not recomputed for `d4e6b57`.

## Complete run at `d4e6b57`

Commands were sequential and did not collect coverage.

| Suite | Command | Result |
|---|---|---|
| SQLite backend | `npm test -- --runInBand --no-coverage` in `backend` | 26 suites, 196 tests, all passed. 63.753 seconds. Exit 0 |
| PostgreSQL | `npx jest --config jest.postgres.config.js --runInBand --no-coverage` in `backend` | 9 suites, 60 tests, all passed. 440.008 seconds. Exit 0. `pg` printed an SSL mode warning |
| Frontend | `npx vitest run --fileParallelism=false` in `frontend` | 22 files, 123 tests, all passed. 128.20 seconds. Exit 0 |

Total: **379 passed**.

jsdom printed `HTMLCanvasElement.getContext` is not implemented, and "Not implemented: navigation to another Document". Those warnings did not fail the frontend run.

| Check | Exit |
|---|---|
| Backend `tsc --noEmit` | 0 |
| Backend `tsc` production build | 0 |
| Frontend `tsc --noEmit` | 0 |
| Frontend production build | 0 |

The frontend production build wrote `assets/index-CyVhDFxU.js` and `assets/index-B5Mnw0Ow.css`.

## Coverage run at `f0625f4`

| Suite | Command | Result |
|---|---|---|
| SQLite backend with coverage | `npm run test:coverage -- --runInBand` in `backend` | 26 suites, 194 tests, all passed |
| PostgreSQL | `jest --config jest.postgres.config.js --runInBand` in `backend` | 9 suites, 59 tests, all passed. About 432.4 seconds. Exit 0. Jest was not force-exited |
| Frontend with coverage | `vitest run --coverage --fileParallelism=false` in `frontend` | 20 files, 114 tests, all passed |

Total: **367 passed**.

The first frontend coverage attempt used Vitest's default parallel workers and failed one login assertion (`upcoming events` heading not found in time). That test passed when run alone. The sequential rerun then passed 114/114. No frontend product code was changed for that rerun.

### Coverage from that run

Backend percentages are from the SQLite coverage run. The PostgreSQL integration suite was not part of that coverage instrumentation, so PostgreSQL-only files are under-represented in the backend percentages.

| | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| Backend | 71.14% | 59.81% | 83.24% | 71.27% |
| Frontend | 74.83% (1891/2527) | 69.03% (1275/1847) | 78.99% (485/614) | 75.77% (1839/2427) |

### Builds from that run

| Check | Exit |
|---|---|
| Backend `tsc --noEmit` | 0 |
| Backend `tsc` production build | 0 |
| Frontend `tsc --noEmit` | 0 |
| Frontend production build | 0 |

These coverage and build figures belong to `f0625f4` only. The later `d4e6b57` run is the 379-test table above. It did not collect coverage.

## What that complete run covered

The 367 tests include the assessment booking flow and the commercial work that was already committed at `f0625f4`:

- Auth, event CRUD, search, booking, add-seats, and cancellation.
- Discovery, event details, wishlist, recently viewed, and search history.
- Reserved seating, holds, and reserved-versus-general-admission navigation.
- Demo checkout, promo codes, idempotency, free checkout, and failed or cancelled payments that do not book.
- Digital ticket issue, signed QR payload, one-time check-in, and simulated refunds. At that commit the PDF helpers were still placeholder text, not the later real PDF bytes.
- Account profile, password change, and review moderation.
- Notifications, support, and the demo chatbot.
- Admin analytics, CSV export, and audit writes for admin actions.
- PostgreSQL parity against `eventhub_test` only, including pool shutdown without `forceExit`.

## Targeted tests after `f0625f4`

These runs do not replace the 367. They check only the files named below. Counts are passed tests, not a new project total.

### QR, real PDF, check-in rules, and audit persistence

SQLite, from `backend`:

```text
npx jest tests/tickets.refunds.test.ts tests/adminAnalytics.test.ts --testNamePattern "issues unique|one-time check-in|downloadable demo|simulated refund|cancelled ticket|promo code CRUD" --no-coverage
```

Result: **6 passed, 8 skipped** in those two files. The skips are other tests in the same files that the name filter did not select.

What those 6 covered:

- QR payload is `EHTKT-` plus a 64-character hex HMAC, and the payload text does not contain an email address, the word password, bearer, or payment.
- One successful check-in, then a second check-in returns 409.
- A refunded ticket and a cancelled ticket are rejected for check-in.
- Ticket and invoice responses are `application/pdf`, start with `%PDF-`, contain `%%EOF`, and include EventHub, the ticket reference, and the simulated-payment label.
- Creating a promo writes an audit row that `GET /api/admin/audit-logs` returns.
- Audit details that include password, token, card number, or an authorization value are not stored. A non-sensitive nested note is stored.

PostgreSQL, `eventhub_test` only:

```text
npx jest --config jest.postgres.config.js tests/postgres/tickets.refunds.postgres.test.ts --no-coverage
```

Result: **1 passed**. That test covers unique ticket refs, QR payload shape, one check-in, duplicate check-in rejection, PDF and invoice bytes, refunded and cancelled check-in rejection, and a `promo.create` audit row. Node printed the usual `pg` SSL mode warning. The test still exited 0.

Not run on PostgreSQL in this later pass: the rest of the Postgres suite, analytics coverage, and a full SQLite regression.

### Confirmation ticket and related frontend

```text
npx vitest run src/test/seatingCheckout.test.tsx src/test/interactions.test.tsx src/test/soundAndShare.test.tsx src/test/myBookings.test.tsx
```

Result: **4 files, 25 tests, all passed**.

The reserved-checkout success test loads `GET /api/bookings/me` and `GET /api/tickets/me` after payment and expects the confirmation ticket to show the event name, venue, seat label, QR image, Download PNG, Download PDF, Share Ticket, View my bookings, and Browse events. The celebration tests still expect "YOU'RE IN!", the demo transaction reference, and confetti. Canvas image save is not implemented in jsdom (`HTMLCanvasElement.getContext` is not implemented). Those tests still passed.

Earlier in the same local change set, before the confirmation-ticket edit:

```text
npx vitest run src/test/interactions.test.tsx src/test/soundAndShare.test.tsx src/test/myBookings.test.tsx
```

Result: **3 files, 22 tests, all passed**.

```text
npx vitest run src/test/myBookings.test.tsx src/test/adminAnalytics.test.tsx
```

Result: **2 files, 14 tests, all passed**, including the audit-log panel text and a QR image on a confirmed booking card.

## Browser checks that were saved

These are manual checks on the local SQLite app (`http://localhost:5173` and `http://localhost:3001`). They are not a substitute for the automated suites.

| Evidence | Verified in the browser | Not verified |
|---|---|---|
| `12-qr-ticket.png` | Signed QR, ticket reference, event, venue, date, and demo amount on a confirmed booking | Phone-camera scan |
| `13-ticket-pdf.png` | Chrome PDF viewer opened a ticket PDF with EventHub, event details, booking, simulated payment label, and QR | A second desktop PDF application |
| `14-invoice-pdf.png` | Chrome PDF viewer opened an invoice PDF labeled as a simulated payment | A second desktop PDF application |
| `15-admin-audit-log.png` | Operations audit list showed `promo.create` for the local admin after a promo was created | Every admin action in one screenshot |
| `01` through `06`, `08` through `11` | Earlier local checks of the bell, seats, hold, demo checkout, booking labels, analytics, ticket verification, operations, and mobile events | Re-checked after the latest uncommitted edits |
| `07-demo-ticket-and-invoice.png` | Shows the old placeholder text, not a rendered PDF | Do not use this file as PDF proof |

`docs/screenshots/ticket-demo.pdf` and `invoice-demo.pdf` are the files downloaded for the viewer shots. Both responses were HTTP 200 with `Content-Type: application/pdf` and a body starting `%PDF-`.

## Deployment check after the live release

Checked on 13 December 2026 after the site owner deployed Render and Netlify. Production data was not reset. This check did not sign in or place an order.

| Check | Result |
|---|---|
| `GET https://event-ticket-booking-967k.onrender.com/api/health` | 200 `{"status":"ok"}` |
| `GET https://event-ticket-booking-967k.onrender.com/api/checkout/demo-methods` | 401 `Authentication token is required` |
| `GET https://event-ticket-booking-967k.onrender.com/api/tickets/me` | 401 `Authentication token is required` |
| `GET https://event-ticket-booking-967k.onrender.com/api/admin/audit-logs` | 401 `Authentication token is required` |
| `https://eventhub-ticket-booking.netlify.app/` | 200. Bundle `assets/index-BiY5XXwm.js` contains `confirmation-ticket`, `demo-methods`, `select-seats`, and `Download PDF` |

Those routes returned 404 before this deployment. The site owner manually verified login, event discovery, demo checkout, and digital tickets on the live website.

## Explicitly not verified

- Coverage for `d4e6b57`. The percentages above are the `f0625f4` run.
- A physical scan of the QR code.
- A real payment, a real refund of money, or a live venue scanner.
- A fresh automated login, demo payment, or ticket download on the live site. The site owner completed that manual check after deployment.
- Production Neon. Tests that reset schema were limited to `eventhub_test`. No production schema reset was run.

## How to repeat the `d4e6b57` run

From `backend`, with `TEST_DATABASE_URL` pointed at `eventhub_test` and not at production:

```bash
npm test -- --runInBand --no-coverage
npx jest --config jest.postgres.config.js --runInBand --no-coverage
npm run typecheck
npm run build
```

From `frontend`:

```bash
npx vitest run --fileParallelism=false
npm run typecheck
npm run build
```

The `f0625f4` coverage commands were `npm run test:coverage -- --runInBand` and `npx vitest run --coverage --fileParallelism=false`. Do not point `TEST_DATABASE_URL` at the production database.
