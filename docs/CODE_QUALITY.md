# Clean code and SOLID audit

Read-only review of `backend/src` and `frontend/src` on 13 December 2026. Verdicts are PASS, PARTIAL, or NOT APPLICABLE. This pass did not refactor the application or rerun the full suites.

## Existing layered architecture

The SQLite process is layered:

| Layer | Evidence |
|---|---|
| Routes | `backend/src/routes/eventRoutes.ts` imports handlers and middleware and registers paths only |
| App composition | `backend/src/app.ts` mounts `/api/auth`, `/api/events`, `/api/bookings`, `/api/checkout`, and the other routers |
| Controllers | `backend/src/controllers/eventController.ts` validates input and calls a repository |
| Services | `backend/src/services/demoPayments.ts` and `backend/src/services/tickets.ts` hold demo-payment and ticket rules without SQL |
| Repositories | `backend/src/db/bookingRepository.ts` and `backend/src/db/eventRepository.ts` own SQLite access |
| UI | `frontend/src/services/api.ts` is the shared fetch client. `Button`, `EventImage`, `ModalDialog`, and `BookingTicketCard` are reused by pages |

`DATABASE_DRIVER=postgres` does not reuse those route modules. `backend/src/db/postgres/createPostgresApp.ts` (about 2,690 lines) builds a second Express app.

## SOLID

### Single Responsibility — PARTIAL

`eventRoutes.ts` has one job: bind handlers. `eventController.ts` validates a payload and performs the event use case, which is an acceptable controller boundary.

`createPostgresApp.ts` owns CORS (`createCorsMiddleware`), authentication (`createAuthenticate`), event validation (`validateEventPayload`), and every HTTP route. That file changes for transport, security, and business rules.

### Open/Closed — PARTIAL

`backend/src/app.ts` adds a behavior by mounting a new router. The PostgreSQL path adds the same behavior by editing `createPostgresApp.ts`. `validateEventPayload` is copied instead of shared.

### Liskov Substitution — NOT APPLICABLE

There is no domain class hierarchy. SQLite and PostgreSQL repositories are parallel functions, not subtypes of one type.

### Interface Segregation — PASS

Callers import the functions they use. `backend/src/controllers/bookingController.ts` imports `createBookingAtomic`, `cancelBookingAtomic`, and `listBookingsByUserId`. `AuthenticatedRequest` in `backend/src/middleware/authMiddleware.ts` adds only `user?: PublicUser`.

### Dependency Inversion — PARTIAL

Controllers depend on concrete SQLite modules. `bookingController.ts` imports `../db/bookingRepository` and `../db/eventRepository`. `authMiddleware.ts` calls SQLite `findUserById`. The PostgreSQL app constructs its own `createAuthenticate(pool)` rather than depending on a shared auth port.

`demoPayments.ts` and `tickets.ts` are plain modules with no database import. The frontend depends on `frontend/src/services/api.ts` the same way.

Improvement: pass a SQLite database or a Postgres pool into shared handler functions, and keep SQL inside the repositories. That is a later refactor. It is not done here, so production behavior stays as it is.

## PostgreSQL monolithic application

`createPostgresApp` is the production HTTP application when `DATABASE_DRIVER=postgres`. It repeats the SQLite stack in one file under `backend/src/db/`. A route or validation change can be updated on one driver and missed on the other. This audit did not split that file.

## Duplicated validation and middleware

These helpers exist in the SQLite stack and again inside `createPostgresApp.ts`:

- `createCorsMiddleware` (`backend/src/app.ts` and the Postgres app)
- `requireAdmin` (`backend/src/middleware/authMiddleware.ts` and the Postgres app)
- `validateEventPayload` (`backend/src/controllers/eventController.ts` and the Postgres app)

`frontend/src/components/EventCard.tsx` and `DiscoveryEventCard.tsx` both format price, date, and image, then differ on wishlist and booking. That duplication is small next to the server copy.

## Production CORS configuration

`createCorsMiddleware` in `backend/src/app.ts` uses open `cors()` when `CORS_ORIGIN` is empty. The same default is copied into `createPostgresApp.ts`. Production must set `CORS_ORIGIN` to the Netlify origin. An empty value allows any browser origin. JWT and database URLs still come from the environment. `backend/src/utils/jwt.ts` throws if `JWT_SECRET` is unset. `backend/src/db/postgres/runtime.ts` refuses SQLite in production Postgres mode.

Demo payment labels in `demoPayments.ts` are dummy accounts. Tests use `test-jwt-secret-key` and `Password123` only under `backend/tests/`. The custom-domain fixture in the two frontend tests named below is `guest@example.com`. Older commits still contain the previous personal address. History was not rewritten.

## Other checks

| Check | Result |
|---|---|
| Names | PASS. `bookEventHandler`, `parsePositiveId`, `DEMO_PAYMENT_ACCOUNTS`, and `resolveEventImage` describe their jobs. `createPostgresApp` names a second HTTP app. |
| Error handling and validation | PASS. `bookEventHandler` returns 401 for a missing user, 400 for a bad id, conflicting ticket fields, or a non-positive `tickets` value. `authenticate` returns a JSON 401 for a missing or invalid token. |
| TypeScript | PASS. `backend/src` and `frontend/src` had no `any` or `as any` in this search. Bodies are `unknown` and then narrowed. |
| Reusable UI | PASS. Shared components exist. `CheckoutPage.tsx` and `AdminAnalyticsPanels.tsx` still combine layout and requests. |
| Comments | PASS. Comments state CORS, demo-payment, and production-database policy. |
| Red-Green-Refactor | PARTIAL. Early pairs are separate commits, such as `81d0ae4` then `f9f6808` (registration) and `c1947b0` then `d4ad048` (search). `d4e6b57` combines later behavior and its tests in one commit. |
| Unused code | Not measured with a dependency tool. `demoEvents.ts` and `phase1DemoEvents.ts` are both imported by seed scripts. |

## Future refactoring plan

Do this only when a change is already touching the affected code. Do not mix it with a feature.

1. Move shared validation and `requireAdmin` into modules both drivers import.
2. Make HTTP handlers accept the repository functions they need, with SQLite and Postgres implementations behind those functions.
3. Reduce `createPostgresApp.ts` to pool setup, migration startup, and `app.ts` mounting.
4. Require `CORS_ORIGIN` when `NODE_ENV` is production, and keep open CORS for local development and tests.
5. Keep the next behavior change as a failing test commit before the implementation commit.

No step above is applied in the commit that adds this document.
