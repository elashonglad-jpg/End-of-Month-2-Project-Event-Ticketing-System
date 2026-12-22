import pool from "../Db/database.js";

// Create a booking only if there are enough tickets left.
export async function createBooking(attendeeId, eventId, quantity) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const event = await client.query("SELECT * FROM events WHERE id=$1 FOR UPDATE", [eventId]);
    if (!event.rows[0]) { await client.query("ROLLBACK"); return { error: "event_not_found" }; }
    const sold = await client.query(
      "SELECT COALESCE(SUM(quantity),0) AS sold FROM bookings WHERE event_id=$1 AND status <> 'cancelled'", [eventId]
    );
    const left = Number(event.rows[0].capacity) - Number(sold.rows[0].sold);
    if (quantity > left) { await client.query("ROLLBACK"); return { error: "not_enough_tickets", left }; }
    const total = Number(event.rows[0].ticket_price) * quantity;
    const booking = await client.query(
      `INSERT INTO bookings (event_id, attendee_id, quantity, total_amount)
       VALUES ($1,$2,$3,$4) RETURNING *`, [eventId, attendeeId, quantity, total]
    );
    await client.query("COMMIT");
    return { booking: booking.rows[0] };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function listMyBookings(attendeeId) {
  const result = await pool.query(
    `SELECT b.*, e.title, e.event_date, e.venue FROM bookings b
     JOIN events e ON e.id=b.event_id WHERE b.attendee_id=$1 ORDER BY b.created_at DESC`, [attendeeId]
  );
  return result.rows;
}

