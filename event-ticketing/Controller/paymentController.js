import {
  startPayment,
  getPaymentStatus,
  handleMpesaCallback,
  mpesaIsConfigured
} from "../services/paymentServices.js";

export async function processPayment(req, res) {
  const bookingId = Number(req.body.booking_id);
  if (!Number.isInteger(bookingId) || bookingId < 1) {
    return res.status(400).json({ error: "Enter a valid booking_id." });
  }
  if (!mpesaIsConfigured()) {
    return res.status(503).json({ error: "M-Pesa settings are not configured in .env." });
  }

  try {
    const result = await startPayment(req.user.id, bookingId, req.body.phone);
    if (result.error === "booking_not_found") return res.status(404).json({ error: "Booking not found." });
    if (result.error === "already_paid") return res.status(409).json({ error: "Booking is already paid." });
    if (result.error === "booking_cancelled") return res.status(409).json({ error: "Booking is cancelled." });
    if (result.error === "payment_pending") return res.status(409).json({ error: "A payment request is already pending for this booking." });
    if (result.error === "invalid_phone") return res.status(400).json({ error: "Enter a valid Kenyan phone number (e.g. 0712345678)." });
    if (result.error === "invalid_amount") return res.status(400).json({ error: "This booking has no payable amount." });
    if (result.error === "daraja_failed" || result.error === "daraja_error") {
      return res.status(502).json({ error: result.message || "Could not send M-Pesa prompt." });
    }
    return res.status(202).json({
      message: result.customerMessage || "M-Pesa payment request sent. Approve the prompt on your phone.",
      payment: result.payment
    });
  } catch (error) {
    console.error("Could not start payment:", error.message);
    return res.status(500).json({ error: "Could not start payment." });
  }
}

export async function paymentStatus(req, res) {
  const bookingId = Number(req.params.bookingId);
  if (!Number.isInteger(bookingId) || bookingId < 1) {
    return res.status(400).json({ error: "Enter a valid booking id." });
  }
  try {
    const payment = await getPaymentStatus(req.user.id, bookingId);
    if (!payment) return res.status(404).json({ error: "No payment found for this booking." });
    return res.json({ payment });
  } catch (error) {
    console.error("Could not get payment status:", error.message);
    return res.status(500).json({ error: "Could not get payment status." });
  }
}

// Daraja calls this endpoint directly; always acknowledge so it does not retry forever.
export async function mpesaCallback(req, res) {
  if (process.env.MPESA_CALLBACK_SECRET && req.query.secret !== process.env.MPESA_CALLBACK_SECRET) {
    return res.status(401).json({ error: "Invalid callback secret." });
  }
  try {
    const result = await handleMpesaCallback(req.body);
    if (!result.acknowledged) return res.status(400).json({ error: "Invalid callback data." });
    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    console.error("M-Pesa callback error:", error.message);
    return res.json({ ResultCode: 0, ResultDesc: "Accepted" });
  }
}
