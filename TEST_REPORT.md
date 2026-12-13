# EventHub test report

This report records results that were actually run. It does not treat untested behavior as verified.

The last complete automated run is commit `f0625f4` on `feature/commercial-platform-upgrade`. After that commit, local edits were checked with targeted tests only. The full suites, coverage, typecheck, and production builds were not rerun.

## Complete run at `f0625f4`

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

These build commands were not repeated after the uncommitted changes.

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

## Explicitly not verified

- The full SQLite, PostgreSQL, and frontend suites after the uncommitted changes.
- Coverage, typecheck, and production builds after those changes.
- A physical scan of the QR code.
- A real payment, a real refund of money, or a live venue scanner.
- That the deployed Netlify site or Render API currently serves the uncommitted QR, PDF, audit view, or confirmation ticket. Those hosts were not redeployed.
- Production Neon. Tests that reset schema were limited to `eventhub_test`.

## How to repeat the last complete run

From `backend`, with `TEST_DATABASE_URL` pointed at `eventhub_test` and not at production:

```bash
npm run test:coverage -- --runInBand
npx jest --config jest.postgres.config.js --runInBand
npm run typecheck
npm run build
```

From `frontend`:

```bash
npx vitest run --coverage --fileParallelism=false
npm run typecheck
npm run build
```

Do not point `TEST_DATABASE_URL` at the production database.
