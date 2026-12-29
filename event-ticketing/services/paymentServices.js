/*
 * M-Pesa (Daraja) payment service.
 *
 * Plain-English overview of the flow:
 * 1. The attendee picks a booking and enters their M-Pesa phone number.
 * 2. We save a "pending" payment row in our database first, so we have a record
 *    even if Daraja cannot be reached.
 * 3. We ask Daraja for an access token, then send an STK push (the PIN prompt
 *    that appears on the attendee's phone). Daraja gives us a CheckoutRequestID.
 * 4. When the attendee enters their PIN, Safaricom calls our /payments/mpesa-callback
 *    URL with that same CheckoutRequestID and either ResultCode 0 (success) or
 *    another number (cancelled/failed).
 * 5. On success we mark the payment "confirmed" and the booking "paid", then
 *    create the ticket codes and queue the ticket email.
 *
 * Key words:
 * - STK push: the M-Pesa prompt sent to a phone.
 * - Callback: an HTTP request Safaricom sends back to our server when payment finishes.
 * - CheckoutRequestID: the ID that links our payment row to Safaricom's callback.
 * - Idempotent: safe to receive the same callback more than once (we only process it once).
 * - FOR UPDATE: locks a database row while we work on it, so two requests cannot clash.
 */

import pool from "../Db/database.js";
import { prepareTicketDelivery } from "./ticketDeliveryServices.js";

// ---------- Small helper functions ----------

// Daraja uses two different addresses: sandbox for testing, production for real money.
function darajaBaseUrl() {
  return process.env.MPESA_ENV === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
}

// Check that all the M-Pesa keys have been added to the private .env file.
export function mpesaIsConfigured() {
  return Boolean(
    process.env.MPESA_CONSUMER_KEY &&
    process.env.MPESA_CONSUMER_SECRET &&
    process.env.MPESA_SHORTCODE &&
    process.env.MPESA_PASSKEY &&
    process.env.MPESA_CALLBACK_URL
  );
}

// Daraja wants 2547XXXXXXXX or 2541XXXXXXXX. Accept 0712..., +254..., etc.
// Returns null when the phone number is not a valid Kenyan mobile number.
export function formatKenyanPhone(phone) {
  if (typeof phone !== "string") return null;

  // Keep only the digits, e.g. "+254 712 345 678" becomes "254712345678".
  const digits = phone.replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("254")) local = local.slice(3); // remove country code
  else if (local.startsWith("0")) local = local.slice(1); // remove leading zero

  // Kenyan mobile numbers start with 7 or 1 and have 9 digits in total.
  return /^[17]\d{8}$/.test(local) ? `254${local}` : null;
}

// Turn text into Base64, which Daraja requires for the password and OAuth header.
function toBase64(text) {
  return Buffer.from(text).toString("base64");
}

// Daraja wants the time in East Africa Time as YYYYMMDDHHmmss (e.g. 20261229143000).
function darajaTimestamp() {
  // "sv-SE" formats dates as YYYY-MM-DD HH:mm:ss, so removing non-digits gives the right order.
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Nairobi",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).format(new Date()).replace(/\D/g, "");
}

// Step 3a: log in to Daraja with the consumer key and secret to get a short-lived token.
async function getDarajaAccessToken() {
  const baseUrl = darajaBaseUrl();
  const credentials = toBase64(`${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`);
  const response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error("Could not get M-Pesa access token.");
  }
  return { token: data.access_token, baseUrl };
}

// Step 3b: build the JSON body Daraja expects for an STK push.
function buildStkPayload(bookingId, amount, phone) {
  const timestamp = darajaTimestamp();
  const password = toBase64(`${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`);
  return {
    BusinessShortCode: process.env.MPESA_SHORTCODE,
    Password: password,
    Timestamp: timestamp,
    TransactionType: process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline",
    Amount: Number(amount),
    PartyA: phone,                              // the phone paying
    PartyB: process.env.MPESA_SHORTCODE,        // the business receiving
    PhoneNumber: phone,                         // the phone that gets the prompt
    CallBackURL: process.env.MPESA_CALLBACK_URL,
    AccountReference: `BOOKING${bookingId}`,
    TransactionDesc: "Event ticket payment"
  };
}

// Step 3c: send the STK push to Daraja and return their response.
async function sendStkPush(baseUrl, token, payload) {
  const response = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  return response.json().catch(() => ({}));
}

// Mark a pending payment as failed, with a short reason for the attendee.
// Inside a transaction we pass `client` instead of `pool` so we use the same connection.
async function markPaymentFailed(paymentId, description, resultCode = null, callbackBody = null, db = pool) {
  await db.query(
    `UPDATE payments
     SET status='failed', result_code=$2, result_desc=$3, callback_data=$4
     WHERE id=$1 AND status='pending'`,
    [paymentId, resultCode, String(description || "M-Pesa payment failed").slice(0, 500),
      callbackBody ? JSON.stringify(callbackBody) : null]
  );
}

// Read one named value (for example "MpesaReceiptNumber") from Daraja's CallbackMetadata.
function getCallbackValue(callback, name) {
  const items = callback.CallbackMetadata?.Item || [];
  return items.find((item) => item?.Name === name)?.Value;
}

// ---------- Step 1 & 2: create a pending payment, then send the STK push ----------

// Save the pending payment row before calling Daraja.
// The transaction (BEGIN / COMMIT / ROLLBACK) makes sure we never save half a payment.
async function createPendingPayment(attendeeId, bookingId, phone) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Lock the booking row so two payment requests for the same booking cannot clash.
    const bookingResult = await client.query(
      "SELECT * FROM bookings WHERE id = $1 AND attendee_id = $2 FOR UPDATE",
      [bookingId, attendeeId]
    );
    const booking = bookingResult.rows[0];

    if (!booking) {
      await client.query("ROLLBACK");
      return { error: "booking_not_found" };
    }
    if (booking.status === "paid") {
      await client.query("ROLLBACK");
      return { error: "already_paid" };
    }
    if (booking.status === "cancelled") {
      await client.query("ROLLBACK");
      return { error: "booking_cancelled" };
    }

    // If an STK push is already on the attendee's phone, do not send a second one.
    const active = await client.query(
      `SELECT id FROM payments
       WHERE booking_id = $1 AND status = 'pending' AND checkout_request_id IS NOT NULL
       LIMIT 1`,
      [bookingId]
    );
    if (active.rowCount > 0) {
      await client.query("ROLLBACK");
      return { error: "payment_pending" };
    }

    // M-Pesa only accepts whole shillings, and at least 1 shilling.
    const amount = Math.round(Number(booking.total_amount));
    if (!Number.isFinite(amount) || amount < 1) {
      await client.query("ROLLBACK");
      return { error: "invalid_amount" };
    }

    const inserted = await client.query(
      `INSERT INTO payments (booking_id, amount, method, status, phone)
       VALUES ($1, $2, 'mpesa', 'pending', $3)
       RETURNING *`,
      [bookingId, amount, phone]
    );
    await client.query("COMMIT");
    return { payment: inserted.rows[0] };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    // Always give the connection back to the pool, even when something went wrong.
    client.release();
  }
}

// Called by POST /payments/start.
export async function startPayment(attendeeId, bookingId, phone) {
  if (!mpesaIsConfigured()) return { error: "mpesa_not_configured" };
  const formattedPhone = formatKenyanPhone(phone);
  if (!formattedPhone) return { error: "invalid_phone" };

  // Step 1 & 2: save the pending payment in our database.
  const created = await createPendingPayment(attendeeId, bookingId, formattedPhone);
  if (created.error) return created;
  const payment = created.payment;

  // Step 3: talk to Daraja. If anything fails, mark our payment as failed so the user can retry.
  try {
    const { token, baseUrl } = await getDarajaAccessToken();
    const payload = buildStkPayload(bookingId, payment.amount, formattedPhone);
    const data = await sendStkPush(baseUrl, token, payload);

    if (!data.CheckoutRequestID || String(data.ResponseCode) !== "0") {
      const reason = data.errorMessage || data.ResponseDescription || "Could not send M-Pesa prompt.";
      await markPaymentFailed(payment.id, reason);
      return { error: "daraja_failed", message: reason };
    }

    // Save the ID Daraja gave us so we can match it to their callback later.
    const updated = await pool.query(
      `UPDATE payments
       SET checkout_request_id = $2, provider_reference = $2, result_desc = $3
       WHERE id = $1
       RETURNING *`,
      [payment.id, data.CheckoutRequestID, data.ResponseDescription || ""]
    );
    return { payment: updated.rows[0], customerMessage: data.CustomerMessage };
  } catch (error) {
    await markPaymentFailed(payment.id, error.message);
    return { error: "daraja_error", message: error.message };
  }
}

// Used by GET /payments/status/:bookingId so the dashboard can show progress.
export async function getPaymentStatus(attendeeId, bookingId) {
  const result = await pool.query(
    `SELECT p.id, p.status, p.amount, p.method, p.checkout_request_id, p.mpesa_receipt,
            p.result_desc, p.created_at, b.status AS booking_status
     FROM payments p
     JOIN bookings b ON b.id = p.booking_id
     WHERE p.booking_id = $1 AND b.attendee_id = $2
     ORDER BY p.id DESC
     LIMIT 1`,
    [bookingId, attendeeId]
  );
  return result.rows[0] || null;
}

// ---------- Step 4 & 5: handle Safaricom's callback ----------

// Called by POST /payments/mpesa-callback.
// Daraja may send the same callback twice, so this function is idempotent.
export async function handleMpesaCallback(body) {
  const callback = body?.Body?.stkCallback;
  if (!callback || typeof callback.CheckoutRequestID !== "string") {
    return { acknowledged: false };
  }

  const resultCode = Number(callback.ResultCode); // 0 means the payment succeeded
  const receipt = getCallbackValue(callback, "MpesaReceiptNumber") || null;
  const paidAmount = getCallbackValue(callback, "Amount");
  const description = String(callback.ResultDesc || "").slice(0, 500);
  const callbackJson = JSON.stringify(body);

  const client = await pool.connect();
  let confirmedBookingId = null;
  let reason = "failed";
  try {
    await client.query("BEGIN");

    // Find our payment row using the CheckoutRequestID from the callback.
    const result = await client.query(
      `SELECT p.*, b.status AS booking_status
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
       WHERE p.checkout_request_id = $1
       FOR UPDATE`,
      [callback.CheckoutRequestID]
    );
    const payment = result.rows[0];

    // Unknown ID: acknowledge it so Daraja stops retrying, but change nothing.
    if (!payment) {
      await client.query("ROLLBACK");
      return { acknowledged: true, reason: "unknown_checkout_request" };
    }
    // Already handled: do not confirm or create tickets a second time.
    if (payment.status !== "pending") {
      await client.query("ROLLBACK");
      return { acknowledged: true, reason: "already_processed" };
    }

    if (resultCode === 0) {
      // Guard against odd cases: booking cancelled, or less money paid than expected.
      if (payment.booking_status === "cancelled") {
        reason = "booking_cancelled";
        await markPaymentFailed(payment.id, "Booking was cancelled before payment was confirmed", resultCode, body, client);
      } else if (paidAmount != null && Number(paidAmount) < Math.round(Number(payment.amount))) {
        reason = "amount_mismatch";
        await markPaymentFailed(payment.id, "Payment amount was less than the booking total", resultCode, body, client);
      } else {
        reason = "confirmed";
        await client.query(
          `UPDATE payments
           SET status = 'confirmed', mpesa_receipt = $2, provider_reference = $2,
               callback_data = $3, result_code = $4, result_desc = $5
           WHERE id = $1`,
          [payment.id, receipt, callbackJson, resultCode, description]
        );
        await client.query(
          "UPDATE bookings SET status = 'paid' WHERE id = $1 AND status = 'pending'",
          [payment.booking_id]
        );
        confirmedBookingId = payment.booking_id;
      }
    } else {
      // User cancelled or the payment failed: leave the booking pending so they can retry.
      await markPaymentFailed(payment.id, description || "M-Pesa payment failed", resultCode, body, client);
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  // Step 5: create the ticket codes and queue the ticket email job.
  if (confirmedBookingId) {
    try {
      await prepareTicketDelivery(confirmedBookingId);
    } catch (error) {
      console.error("Ticket delivery preparation failed:", error.message);
    }
  }
  return { acknowledged: true, reason };
}
