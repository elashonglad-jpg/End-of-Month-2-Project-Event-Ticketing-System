# Event Ticketing System

A Node.js, Express and PostgreSQL project for browsing events, booking tickets and managing organiser reports.

## Start the website

Open a terminal in `event-ticketing` and run:

```powershell
npm install
npm start
```

Open `http://localhost:3001` in your browser, or use the address printed in the terminal.

The app reads database settings from `.env` in the parent `endmonthproject` folder. The settings are `DB_HOST`, `DB_PORT` (optional), `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `PORT`, `JWT_SECRET` and `JWT_EXPIRES_IN` (optional). Keep your `.env` private and out of Git.

## Set up the database

Use pgAdmin to open the project database. Run `sql/user-fields.sql`, then `sql/schema.sql`, then `sql/ticket-types.sql`, then `sql/ticket-delivery.sql` in the Query Tool. Existing accounts default to the attendee role until the team assigns their role.

## Ticket emails

Add your mail provider's `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` settings to the private `.env`. Start the delivery worker in a second terminal with `npm run deliver:tickets`.

The worker creates ticket codes and queues an email for bookings that are marked paid and have a confirmed payment record. It retries failed email deliveries after five minutes. Email may be delivered twice if the worker stops after sending but before saving the delivery result.

## Current limitation

The M-Pesa endpoint currently creates a pending record. Daraja payment requests and confirmation are not connected yet. Ticket delivery begins only after that integration records a confirmed payment and marks the booking paid.
