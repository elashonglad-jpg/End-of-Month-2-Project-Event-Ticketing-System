import { startPayment } from "../services/paymentServices.js";

export async function processPayment(req, res) {
  const bookingId = Number(req.body.booking_id);
  if (!Number.isInteger(bookingId) || bookingId < 1) {
    return res.status(400).json({ error: "Enter a valid booking_id." });
  }

  try {
    const result = await startPayment(req.user.id, bookingId);
    if (result.error === "booking_not_found") return res.status(404).json({ error: "Booking not found." });
    if (result.error === "already_paid") return res.status(409).json({ error: "Booking is already paid." });
    return res.status(202).json({
      message: "Payment record is pending. Daraja STK push is not connected yet.",
      payment: result.payment
    });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ error: "Could not start payment." });
  }
}

// Never mark a payment as successful until a verified Daraja callback is set up.
export function mpesaCallback(req, res) {
  return res.status(501).json({ error: "Verified M-Pesa callback handling is not set up yet." });
}
