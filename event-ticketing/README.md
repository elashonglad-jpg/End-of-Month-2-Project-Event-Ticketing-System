# Event Ticketing System

A Node.js, Express and PostgreSQL project for browsing events, booking tickets, paying with M-Pesa (Daraja STK push) and managing organiser reports.

## Start the website

Open a terminal in `event-ticketing` and run:

```powershell
npm install
npm start
```

Open `http://localhost:3001` in your browser, or use the address printed in the terminal.

The app reads database and integration settings from `.env` in the parent `endmonthproject` folder. See `.env.example` there for the full list (`DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `PORT`, `JWT_SECRET`, `JWT_EXPIRES_IN`, SMTP and M-Pesa settings). Keep your `.env` private and out of Git.

## Set up the database

Use pgAdmin to open the project database. Run these scripts in the Query Tool in order:

1. `sql/user-fields.sql`
2. `sql/schema.sql`
3. `sql/ticket-types.sql`
4. `sql/ticket-delivery.sql`
5. `sql/mpesa-payments.sql`

Existing accounts default to the attendee role until the team assigns their role.

## M-Pesa payments (Daraja)

Add these settings to the private `.env`:

- `MPESA_ENV` — `sandbox` (default) or `production`
- `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET` — Daraja app credentials
- `MPESA_SHORTCODE` — paybill/business shortcode
- `MPESA_PASSKEY` — Daraja Lipa na M-Pesa passkey
- `MPESA_TRANSACTION_TYPE` — optional, defaults to `CustomerPayBillOnline`
- `MPESA_CALLBACK_URL` — public HTTPS URL for `POST /payments/mpesa-callback` (for local testing use a tunnel such as ngrok; append `?secret=...` if you set `MPESA_CALLBACK_SECRET`)
- `MPESA_CALLBACK_SECRET` — optional shared secret required in the callback query string

Flow:

1. `POST /payments/start` with `{ "booking_id": 1, "phone": "0712345678" }` (Bearer token required) creates a pending payment and sends an STK push.
2. Daraja calls `POST /payments/mpesa-callback`. The callback is idempotent: on `ResultCode: 0` it marks the payment `confirmed` and the booking `paid`; otherwise the payment becomes `failed` and the attendee can retry.
3. `GET /payments/status/:bookingId` lets the dashboard show the current payment status.
4. Once payment is confirmed, ticket codes and an email job are created immediately.

## Ticket emails

Add your mail provider's `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` settings to the private `.env`. Start the delivery worker in a second terminal with `npm run deliver:tickets`.

The worker sends queued ticket emails and retries failed deliveries after five minutes. Email may be delivered twice if the worker stops after sending but before saving the delivery result.

## Tests

```powershell
npm test
```
