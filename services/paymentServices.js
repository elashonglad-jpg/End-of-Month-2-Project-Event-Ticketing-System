import pool from "../Db/database.js";

// Start a pending payment record for this attendee's booking.
// The Daraja STK push still needs to be connected before real payment can happen.
export async function startPayment(attendeeId, bookingId) {
  const booking = await pool.query(
    "SELECT * FROM bookings WHERE id=$1 AND attendee_id=$2",
    [bookingId, attendeeId]
  );

  if (!booking.rows[0]) return { error: "booking_not_found" };
  if (booking.rows[0].status === "paid") return { error: "already_paid" };

  const result = await pool.query(
    `INSERT INTO payments (booking_id, amount, method, status)
     VALUES ($1, $2, 'mpesa', 'pending') RETURNING *`,
    [bookingId, booking.rows[0].total_amount]
  );

  return { payment: result.rows[0] };
}
