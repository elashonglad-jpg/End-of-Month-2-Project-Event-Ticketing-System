import test from "node:test";
import assert from "node:assert/strict";
import { newDb } from "pg-mem";
import pool from "../Db/database.js";
import {
  formatKenyanPhone,
  startPayment,
  handleMpesaCallback,
  mpesaIsConfigured
} from "../services/paymentServices.js";

const mem = newDb();
mem.public.none(`
  CREATE TABLE users (id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE, password_hash TEXT, role TEXT DEFAULT 'attendee', is_active BOOLEAN DEFAULT TRUE);
  CREATE TABLE events (id SERIAL PRIMARY KEY, organiser_id INTEGER, title TEXT, event_date TIMESTAMPTZ, venue TEXT, ticket_price NUMERIC(10,2), capacity INTEGER, created_at TIMESTAMPTZ DEFAULT NOW());
  CREATE TABLE ticket_types (id SERIAL PRIMARY KEY, event_id INTEGER, name TEXT, price NUMERIC(10,2), capacity INTEGER, active BOOLEAN DEFAULT TRUE);
  CREATE TABLE bookings (id SERIAL PRIMARY KEY, event_id INTEGER, attendee_id INTEGER, quantity INTEGER, total_amount NUMERIC(10,2), status TEXT DEFAULT 'pending', ticket_type_id INTEGER, created_at TIMESTAMPTZ DEFAULT NOW());
  CREATE TABLE payments (id SERIAL PRIMARY KEY, booking_id INTEGER, amount NUMERIC(10,2), method TEXT DEFAULT 'mpesa', status TEXT DEFAULT 'pending', provider_reference TEXT, created_at TIMESTAMPTZ DEFAULT NOW(), checkout_request_id TEXT, mpesa_receipt TEXT, callback_data JSONB, result_code INTEGER, result_desc TEXT, phone TEXT);
  CREATE TABLE tickets (id SERIAL PRIMARY KEY, booking_id INTEGER, ticket_code TEXT UNIQUE, checked_in_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT NOW());
  CREATE TABLE ticket_email_jobs (id SERIAL PRIMARY KEY, booking_id INTEGER UNIQUE, recipient TEXT, subject TEXT, message TEXT, sent_at TIMESTAMPTZ, attempts INTEGER DEFAULT 0, next_attempt_at TIMESTAMPTZ DEFAULT NOW(), last_error TEXT, created_at TIMESTAMPTZ DEFAULT NOW());
`);
const { Pool } = mem.adapters.createPg();
const memPool = new Pool();

const envBackup = { ...process.env };
const fetchBackup = globalThis.fetch;
let stkPayloads = [];
let stkResponse = { ResponseCode: "0", ResponseDescription: "Success. Request accepted for processing", CheckoutRequestID: "ws_CO_123", CustomerMessage: "Success. Request accepted for processing" };

function configureEnv() {
  process.env.MPESA_CONSUMER_KEY = "key";
  process.env.MPESA_CONSUMER_SECRET = "secret";
  process.env.MPESA_SHORTCODE = "174379";
  process.env.MPESA_PASSKEY = "passkey";
  process.env.MPESA_CALLBACK_URL = "https://example.test/payments/mpesa-callback";
  process.env.MPESA_ENV = "sandbox";
}

test.before(() => {
  pool.query = (...args) => memPool.query(...args);
  pool.connect = (...args) => memPool.connect(...args);
  globalThis.fetch = async (url, options = {}) => {
    if (url.includes("/oauth/v1/generate")) {
      assert.equal(options.headers.Authorization, `Basic ${Buffer.from("key:secret").toString("base64")}`);
      return { ok: true, json: async () => ({ access_token: "test-token" }) };
    }
    if (url.includes("/mpesa/stkpush/v1/processrequest")) {
      stkPayloads.push(JSON.parse(options.body));
      return { ok: true, json: async () => stkResponse };
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };
});

test.after(() => {
  pool.query = pool.query.bind(pool);
  pool.connect = pool.connect.bind(pool);
  globalThis.fetch = fetchBackup;
  process.env = envBackup;
});

async function seedBooking(quantity = 2) {
  for (const table of ["ticket_email_jobs", "tickets", "payments", "bookings", "ticket_types", "events", "users"]) {
    await pool.query(`DELETE FROM ${table}`);
  }
  await pool.query("INSERT INTO users (id, name, email) VALUES (1, 'Ann', 'ann@example.test')");
  await pool.query("INSERT INTO users (id, name, email) VALUES (2, 'Brian', 'brian@example.test')");
  await pool.query("INSERT INTO events (id, organiser_id, title, event_date, venue, ticket_price, capacity) VALUES (1, 2, 'Show', NOW() + INTERVAL '7 days', 'Nairobi', 500, 100)");
  await pool.query("INSERT INTO ticket_types (id, event_id, name, price, capacity) VALUES (1, 1, 'Standard', 500, 100)");
  await pool.query("INSERT INTO bookings (id, event_id, attendee_id, quantity, total_amount, ticket_type_id) VALUES (1, 1, 1, $1, $2, 1)", [quantity, quantity * 500]);
}

test("phone normalisation accepts Kenyan formats and rejects invalid numbers", () => {
  assert.equal(formatKenyanPhone("0712345678"), "254712345678");
  assert.equal(formatKenyanPhone("+254 712 345 678"), "254712345678");
  assert.equal(formatKenyanPhone("254112345678"), "254112345678");
  assert.equal(formatKenyanPhone("12345"), null);
  assert.equal(formatKenyanPhone(null), null);
});

test("startPayment and callback confirm a payment, issue tickets and are idempotent", async () => {
  await seedBooking(2);
  delete process.env.MPESA_CONSUMER_KEY;
  assert.equal(mpesaIsConfigured(), false);
  const unconfigured = await startPayment(1, 1, "0712345678");
  assert.equal(unconfigured.error, "mpesa_not_configured");
  configureEnv();

  assert.equal((await startPayment(1, 1, "abc")).error, "invalid_phone");
  assert.equal((await startPayment(2, 1, "0712345678")).error, "booking_not_found");

  const started = await startPayment(1, 1, "0712345678");
  assert.equal(started.error, undefined);
  assert.equal(started.payment.checkout_request_id, "ws_CO_123");
  assert.equal(started.payment.status, "pending");
  assert.equal(stkPayloads.length, 1);
  assert.equal(stkPayloads[0].BusinessShortCode, "174379");
  assert.equal(stkPayloads[0].PhoneNumber, "254712345678");
  assert.equal(stkPayloads[0].Amount, 1000);

  assert.equal((await startPayment(1, 1, "0712345678")).error, "payment_pending");

  const callbackBody = {
    Body: { stkCallback: {
      MerchantRequestID: "mr_1",
      CheckoutRequestID: "ws_CO_123",
      ResultCode: 0,
      ResultDesc: "The service request is processed successfully.",
      CallbackMetadata: { Item: [
        { Name: "Amount", Value: 1000 },
        { Name: "MpesaReceiptNumber", Value: "RECEIPT123" }
      ] }
    } }
  };
  const first = await handleMpesaCallback(callbackBody);
  assert.equal(first.reason, "confirmed");

  const payment = (await pool.query("SELECT * FROM payments WHERE id=$1", [started.payment.id])).rows[0];
  assert.equal(payment.status, "confirmed");
  assert.equal(payment.mpesa_receipt, "RECEIPT123");
  assert.equal(payment.provider_reference, "RECEIPT123");
  const booking = (await pool.query("SELECT status FROM bookings WHERE id=1")).rows[0];
  assert.equal(booking.status, "paid");
  assert.equal((await pool.query("SELECT * FROM tickets WHERE booking_id=1")).rowCount, 2);
  assert.equal((await pool.query("SELECT * FROM ticket_email_jobs WHERE booking_id=1")).rowCount, 1);

  const duplicate = await handleMpesaCallback(callbackBody);
  assert.equal(duplicate.reason, "already_processed");
  assert.equal((await pool.query("SELECT * FROM tickets WHERE booking_id=1")).rowCount, 2);
  assert.equal((await startPayment(1, 1, "0712345678")).error, "already_paid");
});

test("failed callback leaves booking pending and allows a retry", async () => {
  await seedBooking(1);
  configureEnv();
  stkResponse = { ...stkResponse, CheckoutRequestID: "ws_CO_FAIL" };
  const started = await startPayment(1, 1, "0712345678");
  assert.equal(started.payment.checkout_request_id, "ws_CO_FAIL");

  const failed = await handleMpesaCallback({ Body: { stkCallback: {
    CheckoutRequestID: "ws_CO_FAIL", ResultCode: 1032, ResultDesc: " cancelled by user"
  } } });
  assert.equal(failed.reason, "failed");
  assert.equal((await pool.query("SELECT status FROM payments WHERE id=$1", [started.payment.id])).rows[0].status, "failed");
  assert.equal((await pool.query("SELECT status FROM bookings WHERE id=1")).rows[0].status, "pending");
  assert.equal((await pool.query("SELECT * FROM tickets WHERE booking_id=1")).rowCount, 0);

  stkResponse = { ...stkResponse, CheckoutRequestID: "ws_CO_RETRY" };
  const retry = await startPayment(1, 1, "0712345678");
  assert.equal(retry.payment.checkout_request_id, "ws_CO_RETRY");
});
