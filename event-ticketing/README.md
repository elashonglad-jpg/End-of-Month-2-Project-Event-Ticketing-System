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

## M-Pesa in plain English (start here)

If you are new to payments, think of it like this:

- **Our server** saves a payment with status `pending` before contacting Safaricom.
- **STK push** is the M-Pesa PIN prompt that pops up on the customer's phone.
- **CheckoutRequestID** is the ticket number Safaricom gives that prompt. We save it so we can match Safaricom's reply to the right booking.
- **Callback** is Safaricom calling our server back after the customer types their PIN. It is *not* someone using our website — it is an automatic request from Safaricom.
- **`ResultCode: 0`** means the customer paid. Any other number means cancelled or failed.
- **Idempotent** means receiving the same callback twice is safe: we only confirm the payment once, so we never create duplicate tickets.

The whole cycle:

```
Customer (dashboard)  -->  POST /payments/start  -->  Our server saves "pending" payment
Our server            -->  Daraja STK push       -->  Customer enters PIN on phone
Safaricom             -->  POST /payments/mpesa-callback (with CheckoutRequestID + ResultCode)
Our server            -->  payment "confirmed", booking "paid" --> ticket codes + email queued
Customer (dashboard)  -->  GET /payments/status/:bookingId  -->  sees confirmation
```

Where the code lives:
- `Controller/paymentController.js` — checks the HTTP request and returns responses.
- `services/paymentServices.js` — the Daraja calls, database updates and callback handling (heavily commented).
- `sql/mpesa-payments.sql` — adds the M-Pesa columns to the `payments` table.

## M-Pesa payments (Daraja) setup

**New to this? Follow [MPESA-SETUP.md](MPESA-SETUP.md) first — it explains `.env`, Daraja accounts, sandbox keys and ngrok step by step.**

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

### If it does not work

- `"M-Pesa settings are not configured in .env"` — one or more `MPESA_*` keys are missing or still blank.
- `"M-Pesa settings are not configured"` / `502 Could not send M-Pesa prompt` — usually wrong sandbox credentials, shortcode or passkey, or no internet access.
- The prompt never arrives — check that the phone is a valid Kenyan number (`0712...`), and that `MPESA_CALLBACK_URL` is a public HTTPS URL (Safaricom cannot reach `localhost`).
- The payment succeeded on the phone but the booking is still `pending` — Safaricom could not reach your callback URL, or `sql/mpesa-payments.sql` was not run. Check the terminal output and the `payments` table.
- `"A payment request is already pending for this booking"` — an STK push is already on the phone; approve it or wait for it to expire.

## Ticket emails

Add your mail provider's `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` settings to the private `.env`. Start the delivery worker in a second terminal with `npm run deliver:tickets`.

The worker sends queued ticket emails and retries failed deliveries after five minutes. Email may be delivered twice if the worker stops after sending but before saving the delivery result.

## Tests

```powershell
npm test
```
