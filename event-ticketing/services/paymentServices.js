import pool from "../Db/database.js";
import { prepareTicketDelivery } from "./ticketDeliveryServices.js";

// Daraja requires the password timestamp in East Africa Time.
function darajaTimestamp() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type).value;
  return `${part("year")}${part("month")}${part("day")}${part("hour")}${part("minute")}${part("second")}`;
}

export function mpesaIsConfigured() {
  return Boolean(
    process.env.MPESA_CONSUMER_KEY && process.env.MPESA_CONSUMER_SECRET &&
    process.env.MPESA_SHORTCODE && process.env.MPESA_PASSKEY &&
    process.env.MPESA_CALLBACK_URL
  );
}

export function formatKenyanPhone(phone) {
  if (typeof phone !== "string") return null;
  const digits = phone.replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("254")) local = local.slice(3);
  else if (local.startsWith("0")) local = local.slice(1);
  return /^[17]\d{8}$/.test(local) ? `254${local}` : null;
}

async function getDarajaToken() {
  const baseUrl = process.env.MPESA_ENV === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";
  const credentials = Buffer.from(
    `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
  ).toString("base64");
  const response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) throw new Error("Could not get M-Pesa access token.");
  return { token: data.access_token, baseUrl };
}

async function markPaymentFailed(paymentId, reason) {
  await pool.query(
    `UPDATE payments SET status='failed', result_desc=$2 WHERE id=$1 AND status='pending'`,
    [paymentId, String(reason).slice(0, 500)]
  );
}

// Create a pending payment record, then send a Daraja STK push to the attendee's phone.
export async function startPayment(attendeeId, bookingId, phone) {
  if (!mpesaIsConfigured()) return { error: "mpesa_not_configured" };
  const formattedPhone = formatKenyanPhone(phone);
  if (!formattedPhone) return { error: "invalid_phone" };

  const client = await pool.connect();
  let payment;
  try {
    await client.query("BEGIN");
    const bookingResult = await client.query(
      "SELECT * FROM bookings WHERE id=$1 AND attendee_id=$2 FOR UPDATE",
      [bookingId, attendeeId]
    );
    const booking = bookingResult.rows[0];
    if (!booking) { await client.query("ROLLBACK"); return { error: "booking_not_found" }; }
    if (booking.status === "paid") { await client.query("ROLLBACK"); return { error: "already_paid" }; }
    if (booking.status === "cancelled") { await client.query("ROLLBACK"); return { error: "booking_cancelled" }; }
    const active = await client.query(
      `SELECT id FROM payments WHERE booking_id=$1 AND status='pending' AND checkout_request_id IS NOT NULL LIMIT 1`,
      [bookingId]
    );
    if (active.rowCount) { await client.query("ROLLBACK"); return { error: "payment_pending" }; }
    const amount = Math.round(Number(booking.total_amount));
    if (!Number.isFinite(amount) || amount < 1) {
      await client.query("ROLLBACK");
      return { error: "invalid_amount" };
    }
    const inserted = await client.query(
      `INSERT INTO payments (booking_id, amount, method, status, phone)
       VALUES ($1, $2, 'mpesa', 'pending', $3) RETURNING *`,
      [bookingId, amount, formattedPhone]
    );
    payment = inserted.rows[0];
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  try {
    const { token, baseUrl } = await getDarajaToken();
    const timestamp = darajaTimestamp();
    const password = Buffer.from(
      `${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`
    ).toString("base64");
    const payload = {
      BusinessShortCode: process.env.MPESA_SHORTCODE,
      Password: password,
      Timestamp: timestamp,
      TransactionType: process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline",
      Amount: Number(payment.amount),
      PartyA: formattedPhone,
      PartyB: process.env.MPESA_SHORTCODE,
      PhoneNumber: formattedPhone,
      CallBackURL: process.env.MPESA_CALLBACK_URL,
      AccountReference: `BOOKING${bookingId}`,
      TransactionDesc: "Event ticket payment"
    };
    const response = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || String(data.ResponseCode) !== "0" || !data.CheckoutRequestID) {
      const reason = data.errorMessage || data.ResponseDescription || "Could not send M-Pesa prompt.";
      await markPaymentFailed(payment.id, reason);
      return { error: "daraja_failed", message: reason };
    }
    const updated = await pool.query(
      `UPDATE payments
       SET checkout_request_id=$2, provider_reference=$2, result_desc=$3
       WHERE id=$1 RETURNING *`,
      [payment.id, data.CheckoutRequestID, data.ResponseDescription || ""]
    );
    return { payment: updated.rows[0], customerMessage: data.CustomerMessage };
  } catch (error) {
    await markPaymentFailed(payment.id, error.message);
    return { error: "daraja_error", message: error.message };
  }
}

export async function getPaymentStatus(attendeeId, bookingId) {
  const result = await pool.query(
    `SELECT p.id, p.status, p.amount, p.method, p.checkout_request_id, p.mpesa_receipt,
            p.result_desc, p.created_at, b.status AS booking_status
     FROM payments p JOIN bookings b ON b.id=p.booking_id
     WHERE p.booking_id=$1 AND b.attendee_id=$2
     ORDER BY p.id DESC LIMIT 1`,
    [bookingId, attendeeId]
  );
  return result.rows[0] || null;
}

// Process a verified Daraja STK callback idempotently, then confirm the booking.
export async function handleMpesaCallback(body) {
  const callback = body?.Body?.stkCallback;
  if (!callback || typeof callback.CheckoutRequestID !== "string") {
    return { acknowledged: false };
  }
  const resultCode = Number(callback.ResultCode);
  const metadata = callback.CallbackMetadata?.Item || [];
  const valueOf = (name) => metadata.find((item) => item?.Name === name)?.Value;
  const receipt = valueOf("MpesaReceiptNumber") || null;
  const paidAmount = valueOf("Amount");
  const callbackJson = JSON.stringify(body);

  const client = await pool.connect();
  let confirmedBookingId = null;
  let reason = "failed";
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `SELECT p.*, b.status AS booking_status
       FROM payments p JOIN bookings b ON b.id=p.booking_id
       WHERE p.checkout_request_id=$1 FOR UPDATE`,
      [callback.CheckoutRequestID]
    );
    const payment = result.rows[0];
    if (!payment) { await client.query("ROLLBACK"); return { acknowledged: true, reason: "unknown_checkout_request" }; }
    if (payment.status !== "pending") { await client.query("ROLLBACK"); return { acknowledged: true, reason: "already_processed" }; }

    const description = String(callback.ResultDesc || "").slice(0, 500);
    if (resultCode === 0) {
      if (payment.booking_status === "cancelled") {
        reason = "booking_cancelled";
        await client.query(
          `UPDATE payments SET status='failed', result_code=$2, result_desc=$3, callback_data=$4 WHERE id=$1`,
          [payment.id, resultCode, "Booking was cancelled before payment was confirmed", callbackJson]
        );
      } else if (paidAmount != null && Number(paidAmount) < Math.round(Number(payment.amount))) {
        reason = "amount_mismatch";
        await client.query(
          `UPDATE payments SET status='failed', result_code=$2, result_desc=$3, callback_data=$4 WHERE id=$1`,
          [payment.id, resultCode, "Payment amount was less than the booking total", callbackJson]
        );
      } else {
        reason = "confirmed";
        await client.query(
          `UPDATE payments
           SET status='confirmed', mpesa_receipt=$2, provider_reference=$2,
               callback_data=$3, result_code=$4, result_desc=$5
           WHERE id=$1`,
          [payment.id, receipt, callbackJson, resultCode, description]
        );
        await client.query(
          "UPDATE bookings SET status='paid' WHERE id=$1 AND status='pending'",
          [payment.booking_id]
        );
        confirmedBookingId = payment.booking_id;
      }
    } else {
      await client.query(
        `UPDATE payments SET status='failed', result_code=$2, result_desc=$3, callback_data=$4 WHERE id=$1`,
        [payment.id, resultCode, description || "M-Pesa payment failed", callbackJson]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  // Create ticket codes and queue the email job once the payment is confirmed.
  if (confirmedBookingId) {
    try {
      await prepareTicketDelivery(confirmedBookingId);
    } catch (error) {
      console.error("Ticket delivery preparation failed:", error.message);
    }
  }
  return { acknowledged: true, reason };
}
