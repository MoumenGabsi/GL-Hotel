# G-Hotel

Monorepo skeleton for a hotel management app.

- `frontend/` — Angular (latest stable, standalone, routing, SCSS, strict)
- `backend/` — NestJS (latest stable, TypeScript, strict)

## Prerequisites

- Node.js 24 and npm
- Docker Desktop, running

## Install

```bash
cd frontend
npm install

cd ../backend
npm install
cp .env.example .env   # local settings, never committed
npm run db:up          # starts PostgreSQL on port 5433
npm run db:migrate     # creates the tables
npm run db:seed        # adds test data (does nothing if there are already users)
```

The seed creates `client@g-hotel.test`, `reception@g-hotel.test` and
`admin@g-hotel.test`. Their password is `SEED_PASSWORD` in `backend/.env`.

## Run

With Docker Desktop running and `backend/.env` in place, from the repository root:

```bash
docker compose up -d
```

This starts the database, the backend and the frontend, and applies any new migration.
They then come back on their own whenever Docker Desktop starts, unless you stop them.

- Edits in `src/` reload by themselves.
- After changing anything else (`package.json`, `angular.json`...): `docker compose up -d --build`
- Logs: `docker compose logs -f backend frontend`
- Stop everything, keeping the data: `docker compose down`
- Test data, on an empty database: `docker compose exec backend npm run db:seed`

### Without Docker

Only the database runs in Docker. If the containers above are running, first free their ports with
`docker compose stop backend frontend`.

Start the backend (port 3001, global prefix `api`):

```bash
cd backend
npm run db:up
npm run start:dev
```

Start the frontend (port 4200, proxies `/api` to `http://localhost:3001`):

```bash
cd frontend
npm start
```

Frontend: http://localhost:4200  
Backend: http://localhost:3001/api

## Accounts and login

| Request | Body |
| --- | --- |
| `POST /api/auth/register` | `nom`, `email`, `telephone`, `motDePasse` (8 characters or more) |
| `POST /api/auth/login` | `email`, `motDePasse`, optional `seSouvenir` |
| `POST /api/auth/logout` | |
| `GET /api/auth/me` | |
| `POST /api/auth/forgot-password` | `email` |
| `POST /api/auth/reset-password` | `token`, `nouveauMotDePasse` |

- The session is a random token in an `HttpOnly` cookie; only its hash is stored, in `sessions`.
  Logging out, resetting the password or deactivating the account ends it at once.
- A login lasts 60 minutes, or 30 days with "Remember me" (see `backend/.env.example`).
- No e-mail is sent yet: in development, password reset and staff invitation links are printed in the backend logs.
- To protect a route, import `AuthModule`, add `@UseGuards(AuthGuard)` and read `req.user`.
  In Angular, use `canActivate: [authGuard]`.
- To protect a route by role, put `@RequireRole(UserRole.Admin)` on the controller or handler.
  In Angular, use `canActivate: [roleGuard('admin')]`, or the ready-made `adminGuard` /
  `receptionGuard`. The server always checks again on every request.

## Roles

Three roles: `client` (Guest), `receptionist` and `admin` (Administrator). Every account created by
`POST /api/auth/register` gets `client`; a `role` field in the body is refused (400). The first
administrator (`admin@g-hotel.test`) is created with a hashed `SEED_PASSWORD` by `npm run db:seed` —
no password is written in the code, and no seed runs in production.

Only an administrator can read accounts or change roles, from the `/admin/users` page or via:

| Request | Body |
| --- | --- |
| `GET /api/users` | |
| `PATCH /api/users/:id/role` | `role`: `client`, `receptionist` or `admin` |

An administrator cannot change their own role. A role change takes effect on the account's next
request, even on an already open session.

**Protecting a new route:** add `@UseGuards(AuthGuard)` and `@RequireRole(UserRole.Admin)` (or
`UserRole.Receptionist, UserRole.Admin`) to the NestJS controller, then
`canActivate: [adminGuard]` (or `roleGuard(...)`) to the Angular route, and show its menu entry
only for the matching `user.role`.

## Staff accounts

Only an administrator can create, list or disable staff, from the `/admin/staff` page or via:

| Request | Body |
| --- | --- |
| `GET /api/staff` | |
| `POST /api/staff` | `nom`, `email` (unique, case-insensitive) |
| `PATCH /api/staff/:id/status` | `isActive` (boolean) |

- `POST /api/staff` creates a receptionist with no password and emits a single-use invitation link
  that expires after `RESET_TOKEN_TTL_MINUTES` (default 30). Only its hash is stored. The new
  receptionist chooses their first password on `/reset-password?token=...` (the same endpoint as
  `POST /api/auth/reset-password`); in development the link is printed in the backend logs.
- `PATCH /api/staff/:id/status` disables or reactivates a receptionist without deleting the account
  or its history. Disabling revokes all their sessions and pending links, so they can no longer log
  in; reactivating does not restore old sessions. If they never chose a password, reactivating
  emits a fresh invitation link.
- An administrator cannot disable their own account or another administrator. Changing roles stays
  in the `Roles` section above.

## Rooms

Any logged-in user can read; only an administrator can write. The pages are under `/admin/rooms`.

| Request | Body |
| --- | --- |
| `GET /api/rooms`, `GET /api/rooms/:id`, `GET /api/room-types` | |
| `POST /api/rooms` | `number`, `typeId`, `capacity`, `pricePerNightMillimes`, optional `description` and `amenityIds` |
| `PATCH /api/rooms/:id` | any of the same fields |
| `DELETE /api/rooms/:id` | |
| `GET /api/rooms/:id/photos/:photoId` | |
| `POST /api/rooms/:id/photos` | multipart, files in `photos` |
| `DELETE /api/rooms/:id/photos/:photoId` | |

- `amenityIds` replaces the room's whole list of amenities; left out, the list does not change.
- A room with a guest checked in, or a confirmed reservation ending today or later, cannot be deleted (409).
- Photos are JPEG, PNG or WebP (checked on the content), 5 MB each, 10 per room.
- Photo files are in `UPLOADS_DIR` (`backend/uploads`, or the `room_photos` volume in Docker). Back them
  up with the database, which only stores their names.
- The database accepts a reservation for a deleted room: `ReservationsService` refuses it, after locking the room.

## Room status

For receptionists and administrators, on `/reception/rooms`. Clients never receive the status.

| Request | Body |
| --- | --- |
| `GET /api/room-statuses` | |
| `POST /api/room-statuses/:roomId/clean`, `POST /api/room-statuses/:roomId/to-clean` | |

- A room only goes from free to occupied (check-in), to waiting to be cleaned (check-out), then to free again
  (staff). Staff can also send a free room back to cleaning, after a mistake or a visit. Anything else is
  refused (409).
- The check-in and check-out call `RoomStatusService.occupy(db, roomId)` and `vacate(db, roomId)` with the manager of
  the transaction that changes the reservation, so both succeed or neither does.
- The status is the state right now. Never use it to know if a room is available on given dates (GH-12): only the
  reservations tell.

## Availability

Any logged-in user can search, on `/rooms`.

| Request | Query |
| --- | --- |
| `GET /api/availability` | `checkIn`, `checkOut` (`YYYY-MM-DD`), `guests`, optional filters `minPriceMillimes`, `maxPriceMillimes`, `typeId`, `amenityIds` (repeated) |

- Returns the rooms free for the whole stay and large enough, the cheapest first. `stay.totalMillimes` is the total
  with promotions, `stay.usualTotalMillimes` without.
- Filters add up, and a room must have all the `amenityIds`. The price limits, both included, apply to the average
  price of a night of the stay, promotions included.
- Arrival is today or later (in Tunis), and a stay lasts 1 to 30 nights. Arriving the day another guest leaves is
  allowed. Cancelled reservations do not block a room.
- GH-14, GH-15, GH-17: import `AvailabilityModule`, check new dates with `checkStayDates`, then lock the room and call
  `AvailabilityService.isFree(roomId, checkIn, checkOut, { db, exceptReservationId })` in the same transaction. It only
  looks at the reservations: also check that the room is not deleted and is large enough.

## Reservations

For clients only, and each one sees only their own. `/rooms` leads to `/book/:roomId`, where the client checks
the stay before confirming it, then to `/reservations/:id`. `/reservations` lists them all.

| Request | Body or query |
| --- | --- |
| `GET /api/reservations` | |
| `GET /api/reservations/quote` | `roomId`, `checkIn`, `checkOut`, `guests` |
| `POST /api/reservations` | the same, and `expectedTotalMillimes`: the total the client saw |
| `GET /api/reservations/:id` | |
| `GET /api/reservations/:id/options` | `checkIn`, `checkOut`, `guests`: the rooms it can move to |
| `PUT /api/reservations/:id` | as for `POST` |
| `POST /api/reservations/:id/cancel` | |

- The list has three groups: `upcoming`, with the current stays, `past` and `cancelled`. A guest who has not
  checked out is always in the first. A confirmed stay nobody came for ends up in the second.
- The server works out the price. If it is not `expectedTotalMillimes` any more, nothing is booked (409).
- The room is locked while its dates are checked, so only one of several simultaneous bookings succeeds (409).
- The confirmation e-mail is printed in the backend logs in development. No e-mail service is set up yet: connect
  it in `MailService`.
- A client can change or cancel up to `CANCELLATION_DEADLINE_HOURS` (48 by default, see `backend/.env.example`)
  before midnight, in Tunis, at the start of the arrival day, and never once checked in (409).
- Other dates or another room are priced again, every night, at today's prices and promotions. Changing only the
  number of guests keeps the frozen price.
- A cancelled reservation frees its dates, sends an e-mail and stays in the database.
- To book from elsewhere: import `ReservationsModule` and call `ReservationsService.book` with `customer` (`{ userId }`, or
  `{ guestName, guestPhone }`), `source` and `createdById`. All the rules are inside.

## Desk reservations

For receptionists and administrators, on `/reception/reservations/new`: a stay booked on site or by phone, with the
same rules and prices as online.

| Request | Body or query |
| --- | --- |
| `GET /api/reception/clients` | `query` (part of a name, e-mail or phone), `limit` (20 or less) |
| `GET /api/reception/reservations/quote` | as online |
| `POST /api/reception/reservations` | as online, with `source` (`on_site` or `phone`) and either `userId`, or `guestName` and `guestPhone` |

- `createdById` keeps who made the booking.

## Check-in and check-out

For receptionists and administrators. `/reception/today` lists the arrivals and departures of the day, with the guests
still expected from the days before and those who should have left. The buttons are on the page of the reservation.

| Request | |
| --- | --- |
| `GET /api/reservations/:id/qr-code` | the client's own code, as a PNG image |
| `GET /api/reception/today` | |
| `GET /api/reception/scan/:token` | the reservation of a QR code |
| `POST /api/reception/reservations/:id/check-in`, `POST /api/reception/reservations/:id/check-out` | |

- Every reservation gets a QR code: a link with 256 random bits and nothing about the client. It is attached to the
  confirmation e-mail, also for a desk booking on an account, and shown on the client's reservation page.
- To scan it, use the camera of a phone where a staff member is logged in, or a hand-held scanner in the search field of
  `/reception/reservations`. For anybody else the link opens nothing. `FRONTEND_URL` must be an address the phone can
  open: `localhost` only works on the same computer.
- Check-in: from the arrival day to the departure day, and only into a free room, not one that is occupied or waiting to
  be cleaned. Check-out: only once the invoice is fully paid. Anything else is refused (409).

## Invoices and payments

For receptionists and administrators. `/reception/reservations` finds a reservation, whose page has its invoice and
payments. The invoice opens on a page made to be printed, or saved as a PDF from the browser.

| Request | Body or query |
| --- | --- |
| `GET /api/reception/reservations` | `query`: part of the number, or of the customer's name, phone or e-mail |
| `GET /api/reception/reservations/:id` | |
| `GET /api/reception/reservations/:id/invoice` | null until it is issued |
| `POST /api/reception/reservations/:id/invoice` | |
| `POST /api/reception/reservations/:id/payments` | `method` (`cash` or `card`), `amountMillimes`, `expectedRemainingMillimes`: the rest to pay on screen |

- Prices include the VAT, `TAX_RATE_PERCENT` (7 by default): the client pays the total shown when booking. An invoice
  keeps the rate it was issued with.
- An invoice uses the prices frozen on the reservation. Once it is issued, the client cannot change or cancel the stay
  online any more (409). A cancelled reservation cannot be invoiced.
- Invoice numbers follow each other within a year, without gaps: `INV-2027-00001`.
- `unpaid`, `partial` or `paid` comes from the payments and is never stored. Payments cannot exceed the total.
- No card data is ever asked for or stored, only the method.

## Dashboard

For administrators only, on `/admin/dashboard`.

| Request | Query |
| --- | --- |
| `GET /api/dashboard` | `from`, `to` (`YYYY-MM-DD`, both included, 366 days at most) |

- Occupancy is the occupied nights out of the available ones. A night is occupied when the guest came or is still
  expected, not when the stay was cancelled or nobody arrived. A room is available from the day it is added until it is
  deleted.
- Revenue is the payments received in the period, tax included, whatever the dates of the stay.
- Arrivals, departures and cancellations count what was done in the period: check-ins, check-outs, cancelled stays.
- Days are those of the hotel, in Tunis.

## Amenities

Any logged-in user can read; only an administrator can write. The page is `/admin/amenities`; amenities are
ticked on the form of each room.

| Request | Body |
| --- | --- |
| `GET /api/amenities` | |
| `POST /api/amenities`, `PATCH /api/amenities/:id` | `name` (50 characters or less) |
| `DELETE /api/amenities/:id` | |

- Two names that differ only by letter case or extra spaces are duplicates (409). Accents do count.
- Deleting an amenity takes it off every room that has it.
- Rooms come with their `amenities` (`id` and `name`).

## Prices

Prices are in Tunisian dinars, always stored and sent as whole millimes (1 TND = 1000), so no decimal number is
ever added up. The page is `/admin/prices`; a single room is priced on its own form.

| Request | Body |
| --- | --- |
| `PATCH /api/room-types/:id/price` (administrator) | `pricePerNightMillimes`, given to every room of the type |

- `PricingService.quoteStay(roomId, checkIn, checkOut)` is the only place that prices a stay (GH-14, GH-17):
  import `PricingModule`. It gives each night and the total. Pass it the manager of the transaction that locked
  the room, then save its nights in `reservation_nights`.
- Rooms come with `currentOffer`: tonight's promotional price (`name`, `endsOn`, `priceMillimes`), or null. Show
  it with `<app-price>`, which crosses out the usual price. For other dates, use `quoteStay`.
- The nights saved with a reservation are what the client pays: a later price change does not touch them.

## Promotions

For administrators only, under `/admin/promotions`.

| Request | Body |
| --- | --- |
| `GET /api/promotions`, `GET /api/promotions/:id` | |
| `POST /api/promotions`, `PUT /api/promotions/:id` | `name`, `discountType` (`percentage` or `amount`), `discountValue` (whole percent, or millimes), `startsOn`, `endsOn`, `roomIds`, `roomTypeIds` |
| `DELETE /api/promotions/:id` | |

- `startsOn` and `endsOn` are the first and last discounted nights. A stay is discounted night by night.
- Promotions do not add up: each night gets the one with the lowest price.
- A percentage is rounded to the nearest millime.
- A discount that leaves nothing to pay in one of its rooms is refused. If the price of a room drops later,
  the promotion is ignored for that room.

## Test

```bash
cd backend
npm test             # unit tests
npm run test:e2e     # needs db:up and .env; the schema tests use their own temporary database
```

## Database

PostgreSQL 16 with TypeORM. Entities are in `backend/src/database/entities`.

The schema only changes through migrations. To change it:

1. Edit the entity (a new one must be added to `entities/index.ts`).
2. `npm run db:migrate`, so your database is up to date.
3. `npm run db:generate -- src/database/migrations/WhatChanged`
4. Read the generated SQL, then `npm run db:migrate` again.
5. Commit the migration, and tell the other member.

Never edit a migration that is already on the main branch: add a new one.
`npm run db:revert` undoes the last one. `npm run db:down` stops all the containers and keeps the data.

### Conventions

- **Money** is a whole number of millimes: 1 TND = 1000. Fields end in `Millimes`.
- **Stay dates** are `YYYY-MM-DD` strings with no time. Other times are UTC.
- **Room status** is the state right now. Availability on given dates comes from the reservations only.
- **Deleting a room** is a soft delete (`softDelete`), so past reservations keep their room.
- **Passwords** go through `hashPassword` / `verifyPassword` in `backend/src/common/password.ts`.

### Reservation format

| Field | Type | Notes |
| --- | --- | --- |
| `number` | string | unique |
| `roomId` | integer | |
| `userId` | integer or null | client account |
| `guestName`, `guestPhone` | string or null | both required when there is no `userId` |
| `createdById` | integer or null | staff member who made the booking |
| `checkIn`, `checkOut` | `YYYY-MM-DD` | the departure night is not included |
| `guests` | integer | |
| `status` | `confirmed`, `checked_in`, `checked_out`, `cancelled` | |
| `source` | `online`, `on_site`, `phone` | |
| `totalMillimes` | integer | sum of the nights' `priceMillimes` |
| `nights[]` | `night`, `basePriceMillimes`, `priceMillimes`, `promotionId` | one row per night, price frozen at booking |

Example (3 nights at 165 TND, 10 % off):

```json
{
  "number": "TEST-0003",
  "roomId": 4,
  "userId": 1,
  "guestName": null,
  "guestPhone": null,
  "createdById": null,
  "checkIn": "2027-01-04",
  "checkOut": "2027-01-07",
  "guests": 2,
  "status": "confirmed",
  "source": "online",
  "totalMillimes": 445500,
  "nights": [
    { "night": "2027-01-04", "basePriceMillimes": 165000, "priceMillimes": 148500, "promotionId": 1 },
    { "night": "2027-01-05", "basePriceMillimes": 165000, "priceMillimes": 148500, "promotionId": 1 },
    { "night": "2027-01-06", "basePriceMillimes": 165000, "priceMillimes": 148500, "promotionId": 1 }
  ]
}
```

PostgreSQL refuses two stays that overlap in the same room, unless one is cancelled: the insert or
update fails with code `23P01` (constraint `reservations_no_overlap`), to be answered with a 409.
An arrival on another stay's departure day is allowed.
