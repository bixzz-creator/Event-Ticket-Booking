# EventHub

EventHub is an event ticket booking application. Customers can discover events, book general-admission tickets or reserved seats, pay with a clearly labeled demo checkout, and open a digital ticket. Admins manage events, seating, reviews, support, analytics, CSV export, and an audit log.

This repository is the Incubyte assessment project plus later commercial features. The verified application commit is `d4e6b57`. It is on `main` as merge commit `e77c8d7`. That release passed 379 tests, typechecks, and both production builds. The live Render API and Netlify site were checked after deployment on 13 December 2026.

**Live application:** https://eventhub-ticket-booking.netlify.app

## Demo Login Credentials

This is a public assessment demonstration environment. All payments are simulated. No real money is collected.

| Account | Email | Password |
|---|---|---|
| Demo User | reviewer.user@example.com | smDucE8tKDL8iH2eHfLGPYKu |
| Demo Admin | reviewer.admin@example.com | HCw7gbEZQRQeVV6h2uv7PcGd |

The demo user can browse and book. The demo admin can also open admin event management. These accounts do not grant access to the database or hosting dashboards.

## Mandatory assessment features

- User registration and login with a hashed password and a JWT.
- Protected routes. Admin-only event management.
- Create, update, and delete events. Add seats to an existing event.
- Upcoming event list, search, and filters (name, venue, category, date, price).
- Book tickets with the required `tickets` field. Seat counts decrease only for a successful booking.
- Cancel a booking and restore seats. Block cancellation after the event has started.
- List the signed-in user's bookings with event details.
- Input validation and consistent JSON errors.

## Additional commercial features

- Public highlights and a Phase 1 demo event catalogue.
- Discovery feeds, browse, sorting, pagination, cities, and search suggestions.
- Wishlist, recently viewed events, and search history.
- Event details, share actions, and calendar download.
- Reserved seating: categories, seat map, holds, and a reserved-versus-general-admission booking path.
- Demo checkout with promo codes, idempotency, and free checkout. Failed or cancelled demo payments do not create a booking.
- Digital tickets with a signed QR payload, one-time check-in, and rejection of duplicate, cancelled, and refunded tickets.
- Simulated refunds that restore inventory once.
- Account profile, password change, and moderated reviews.
- In-app notifications, support tickets, FAQs, and a local demo chatbot. No paid external APIs.
- Admin analytics from the database, bookings CSV export, and audit records for supported admin actions.
- Registration email typo suggestion that does not block custom domains.

Signed QR display, real PDF ticket and invoice downloads, the admin audit-log view, and the confirmation-page ticket card are included in `d4e6b57`.

## Technology stack and architecture

| Layer | Choice |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Framer Motion |
| Frontend tests | Vitest, React Testing Library |
| Backend | Node.js, Express 5, TypeScript |
| Auth | bcrypt password hashes, JWT |
| Databases | SQLite (`better-sqlite3`) for local development and Jest; PostgreSQL (`pg`) for production and `eventhub_test` integration tests |
| QR | `qrcode` for the signed ticket payload |

The browser talks to the Vite dev server on port 5173. Vite proxies `/api` to the Express API on port 3001. The API uses one driver at a time. `DATABASE_DRIVER=sqlite` uses the local file. `DATABASE_DRIVER=postgres` uses `DATABASE_URL`. Schema changes are additive migrations `001` through `006`, applied when the process starts. PostgreSQL destructive test setup is allowed only for a database named `eventhub_test` that is not the production URL.

## Architecture trade-offs

The SQLite API is split into routes, controllers, services, and repositories. The PostgreSQL API repeats validation, auth, and route handlers inside `backend/src/db/postgres/createPostgresApp.ts`. Production must set `CORS_ORIGIN`; an empty value leaves CORS open. Details, evidence, and the deferred refactor are in [docs/CODE_QUALITY.md](docs/CODE_QUALITY.md).

## Local setup

Requirements: Node.js, npm, and Git. PostgreSQL is required only for `npm run test:postgres`.

### Backend

```bash
cd backend
npm install
copy .env.example .env
```

Fill `.env` locally. Do not commit it. Start the API:

```bash
npm run dev
```

Health check: `GET http://localhost:3001/api/health` returns `{ "status": "ok" }`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Leave `VITE_API_BASE_URL` unset so the dev server proxies `/api` to `http://localhost:3001`.

## Environment variables

Copy `backend/.env.example` and `frontend/.env.example`. Use placeholders. Do not put real passwords, Neon URLs, or JWT secrets in Git.

Backend:

```bash
PORT=3001
DB_PATH=./data/database.sqlite
JWT_SECRET=replace-with-a-long-random-string
JWT_EXPIRES_IN=1h

# Production Postgres only. Never point Jest at this.
# DATABASE_URL=postgresql://USER:PASSWORD@HOST/database?sslmode=require
# DATABASE_URL_POOLED=postgresql://USER:PASSWORD@HOST/database?sslmode=require

# Isolated test database. Name must be eventhub_test and must differ from DATABASE_URL.
# TEST_DATABASE_URL=postgresql://USER:PASSWORD@HOST/eventhub_test?sslmode=require

ADMIN_NAME=EventHub Admin
ADMIN_EMAIL=admin@eventhub.local
ADMIN_PASSWORD=replace-with-a-local-admin-password

# Production browser origin. Empty means permissive CORS for local development.
# CORS_ORIGIN=https://eventhub-ticket-booking.netlify.app
```

Frontend production builds:

```bash
VITE_API_BASE_URL=https://event-ticket-booking-967k.onrender.com
```

Local Vite does not need this variable.

## Database, migrations, and demo data

SQLite is the local default. The file is `backend/data/database.sqlite` when `DB_PATH=./data/database.sqlite`. That file is gitignored.

On startup the API applies:

| Migration | Purpose |
|---|---|
| `001_phase1_event_metadata` | Event metadata and discovery fields |
| `002_phase2_seating_checkout` | Categories, seats, holds, demo payments, promos |
| `003_phase4_tickets_refunds` | Tickets and refunds |
| `004_phase5_user_account` | Profile preferences and review moderation |
| `005_phase6_notifications_support` | Notifications and support |
| `006_phase7_admin_analytics` | Audit logs |

Create the local admin once, then optionally load the demo catalogue. Both scripts are safe to run again: the admin script skips an existing admin, and the demo script does not delete existing rows.

```bash
cd backend
npm run seed:admin
npm run seed:demo
```

`seed:admin` reads `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` from the environment and stores a bcrypt hash. `seed:demo` inserts upcoming demo events, including a sold-out event.

PostgreSQL integration tests use `TEST_DATABASE_URL` and refuse to reset any database other than `eventhub_test`. Do not run them against the production Neon database.

## API endpoints

Authenticated routes need `Authorization: Bearer <token>`. Admin routes also need `role: admin`.

### Health and auth

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |

### Discovery and events

| Method | Path | Access |
|---|---|---|
| GET | `/api/discovery/public-highlights` | Public |
| GET | `/api/discovery/feeds` | User |
| GET | `/api/discovery/cities` | User |
| GET | `/api/discovery/suggestions` | User |
| GET | `/api/events` | User |
| GET | `/api/events/search` | User |
| GET | `/api/events/browse` | User |
| GET | `/api/events/:id` | User |
| GET | `/api/events/:id/calendar.ics` | User |
| GET | `/api/events/:id/categories` | User |
| GET | `/api/events/:id/seats` | User |
| GET | `/api/events/:id/reviews` | User |
| POST | `/api/events/:id/reviews` | User |
| POST | `/api/events` | Admin |
| PUT | `/api/events/:id` | Admin |
| DELETE | `/api/events/:id` | Admin |
| POST | `/api/events/:id/add-seats` | Admin |
| PUT | `/api/events/:id/seating` | Admin |
| POST | `/api/events/:id/holds` | User |
| DELETE | `/api/events/holds/:holdId` | User |
| POST | `/api/events/:id/holds/release-expired` | User |
| POST | `/api/events/:id/book` | User. Body field `tickets` is required |

### Checkout, bookings, tickets

| Method | Path | Access |
|---|---|---|
| GET | `/api/checkout/demo-methods` | User |
| POST | `/api/checkout/preview` | User |
| POST | `/api/checkout/pay` | User |
| GET | `/api/bookings/me` | User |
| POST | `/api/bookings/:id/cancel` | User |
| POST | `/api/bookings/:id/refund` | User |
| GET | `/api/tickets/me` | User |
| GET | `/api/tickets/:ticketRef/pdf` | Owner. `application/pdf` |
| GET | `/api/tickets/:ticketRef/invoice` | Owner. `application/pdf` |
| POST | `/api/tickets/verify` | Admin. Also mounted at `/api/admin/tickets/verify` |
| POST | `/api/tickets/check-in` | Admin. Also mounted at `/api/admin/tickets/check-in` |

The QR payload is `EHTKT-…` plus an HMAC. It does not include email, password, or payment credentials.

### Account, notifications, support, admin

| Method | Path | Access |
|---|---|---|
| GET, PUT | `/api/me/profile` | User |
| PUT | `/api/me/password` | User |
| GET | `/api/me/payments` | User |
| GET, POST | `/api/me/wishlist` | User |
| DELETE | `/api/me/wishlist/:eventId` | User |
| GET, POST | `/api/me/recently-viewed` | User |
| GET, POST, DELETE | `/api/me/search-history` | User |
| PUT, DELETE | `/api/reviews/:id` | User |
| PATCH | `/api/admin/reviews/:id/moderate` | Admin |
| GET | `/api/notifications` | User |
| GET | `/api/notifications/unread-count` | User |
| GET | `/api/notifications/delivery-logs` | User |
| POST | `/api/notifications/read-all` | User |
| PATCH | `/api/notifications/:id/read` | User |
| GET | `/api/support/faqs` | Public |
| POST | `/api/support/chatbot` | Public |
| GET, POST | `/api/support/tickets` | User |
| GET | `/api/support/tickets/:id` | User |
| POST | `/api/support/tickets/:id/messages` | User |
| GET | `/api/admin/support/tickets` | Admin |
| POST | `/api/admin/support/tickets/:id/replies` | Admin |
| GET | `/api/admin/analytics` | Admin |
| GET, POST | `/api/admin/promos` | Admin |
| PUT, DELETE | `/api/admin/promos/:id` | Admin |
| GET | `/api/admin/bookings` | Admin |
| GET | `/api/admin/payments` | Admin |
| GET | `/api/admin/reviews` | Admin |
| GET | `/api/admin/audit-logs` | Admin |
| GET | `/api/admin/reports/export?type=bookings` | Admin. CSV |

Audit details drop keys that look like passwords, tokens, cards, or authorization values. Customer bookings do not write audit rows. Admin promo, review, seating, support, and admin-refund actions do.

## TDD

Features were added with a failing test commit, then an implementation commit. Examples that are in Git:

| Red | Green |
|---|---|
| `d41922f` failing seating, hold, and booking-guard tests | `52b18bc` categories, seat map, holds, reserved booking guard |
| `1d20d19` failing demo payment and atomic checkout tests | `cf42565` demo payments, promo validation, atomic confirmation |
| `07a5b96` failing digital ticket, check-in, and refund tests | `ac07464` digital tickets, QR check-in, simulated refunds |
| `734b6b4` failing reserved versus general-admission navigation tests | `bbe7c3e` reserved cards open seat selection |
| `f8f74d7` failing Phase 7 analytics tests | `205275d` analytics dashboard, CSV export, audit logs |
| `1f9e634` failing notification bell and support UI tests | `60dd0ca` notification bell, Help/Support, demo chatbot |

Refactor and stabilization commits after green tests include `a88cd75` (discovery test mocks), `b3e0068` (notification fetch counts), and `f0625f4` (PostgreSQL `eventhub_test` setup and Jest shutdown).

## Tests and coverage

The latest complete run is commit `d4e6b57`, recorded in `TEST_REPORT.md`. It used `--no-coverage`.

| Suite | Result |
|---|---|
| SQLite backend | 26 suites, 196 tests passed |
| PostgreSQL `eventhub_test` | 9 suites, 60 tests passed |
| Frontend | 22 files, 123 tests passed |
| Total | 379 passed |

Backend and frontend typechecks and production builds exited 0 on that same run.

Coverage below is from the earlier complete run at `f0625f4` (367 tests). It was not recomputed for `d4e6b57`.

| | Statements | Branches | Functions | Lines |
|---|---:|---:|---:|---:|
| Backend at `f0625f4` (SQLite suite) | 71.14% | 59.81% | 83.24% | 71.27% |
| Frontend at `f0625f4` | 74.83% | 69.03% | 78.99% | 75.77% |

Backend coverage does not include the PostgreSQL integration run.

## Screenshots

Files in `docs/screenshots/`:

| File | What it shows |
|---|---|
| `01-events-navbar-bell.png` | Events page and navbar bell |
| `02-reserved-seats-selected.png` | Reserved seat selected |
| `03-checkout-hold-and-methods.png` | Hold countdown and demo payment methods |
| `04-demo-payment-confirmed.png` | Successful demo payment |
| `05-seats-booked-selected-accessible.png` | Booked, selected, and accessible seats |
| `06-bookings-labels-refund.png` | Demo amount, booking total, and refund label |
| `07-demo-ticket-and-invoice.png` | Earlier placeholder ticket text. Superseded by the PDF viewer shots below |
| `08-admin-ticket-verification.png` | Admin ticket verification result |
| `09-admin-analytics.png` | Admin analytics from the database |
| `10-admin-operations-csv.png` | Operations panel, including Export CSV |
| `11-mobile-events.png` | Mobile events layout |
| `12-qr-ticket.png` | Signed QR on a confirmed ticket |
| `13-ticket-pdf.png` | Ticket PDF open in Chrome's PDF viewer |
| `14-invoice-pdf.png` | Invoice PDF open in Chrome's PDF viewer |
| `15-admin-audit-log.png` | Admin audit log after a promo was created |
| `ticket-demo.pdf`, `invoice-demo.pdf` | The PDF files opened for those viewer shots |

`07-demo-ticket-and-invoice.png` is not a rendered PDF. Use `13` and `14` for the PDF viewer.

## My AI Usage

Cursor was the coding environment for this project. The Cursor agent wrote most of the later implementation, tests, browser checks, and this documentation from the requirements in the chat. I reviewed the direction of each change, including what not to build, and the agent was told to keep payments simulated, avoid production database changes, and not invent test results.

ChatGPT was used for architecture planning, prompt preparation, TDD guidance, debugging suggestions, and final review. Cursor was used for implementation and testing. Git commits that include that help carry `Co-authored-by: ChatGPT <chatgpt@openai.com>` together with the Cursor trailer. The complete ChatGPT conversation is the share link in [prompts/ChatGPT-history.md](prompts/ChatGPT-history.md). This document does not copy or rewrite that conversation.

AI output was checked against the repository. The 379-test figure is the `d4e6b57` run. The coverage table is the earlier `f0625f4` run and was not recomputed. Physical QR scanning was not treated as verified just because a QR image was generated.

## Known limitations

- Checkout uses predefined demo accounts. No real payment gateway, card data, or money movement is involved. Confirmation copy says that no real money was deducted.
- The signed QR was generated with the `qrcode` library and shown in the browser and in the ticket PDF. It was not scanned with a physical phone camera.
- Ticket and invoice PDFs are valid PDF documents. `pdfkit` 0.21 was not used because its fontkit build failed to load under Jest.
- Audit rows are written for supported admin actions. A new database correctly returns an empty audit list until an admin action runs.
- Coverage percentages in this document are from `f0625f4`. The `d4e6b57` run did not collect coverage.
- The help chatbot is a local demo. It does not call a paid AI API.
- This automated check did not sign in or place a demo order. The site owner manually verified login, discovery, demo checkout, and digital tickets on the live website after deployment.

## Repository and deployment

| | Location | Status |
|---|---|---|
| GitHub | https://github.com/bixzz-creator/Event-Ticket-Booking | `main` contains `d4e6b57` via merge `e77c8d7` |
| Live API | https://event-ticket-booking-967k.onrender.com | `GET /api/health` returned 200 `{"status":"ok"}`. `GET /api/checkout/demo-methods`, `GET /api/tickets/me`, and `GET /api/admin/audit-logs` returned 401 `Authentication token is required` |
| Live site | https://eventhub-ticket-booking.netlify.app | HTTP 200. The published bundle `assets/index-BiY5XXwm.js` contains the confirmation ticket, demo checkout, seat selection, and PDF download UI |

The 401 responses show those routes are deployed and require a signed-in user. They previously returned 404 on the old API. The site owner manually verified login, event discovery, demo checkout, and digital tickets on the live website. Production data was not reset for this check. Credential rotation was not performed from this repository.
