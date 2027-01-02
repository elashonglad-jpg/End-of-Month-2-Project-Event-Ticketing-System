import pool from "../Db/database.js";

// Lock the event while checking availability so simultaneous bookings cannot oversell.
export async function createBooking(attendeeId, eventId, quantity, typeId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const event = await client.query("SELECT * FROM events WHERE id=$1 AND event_date>NOW() FOR UPDATE", [eventId]);
    if (!event.rows[0]) { await client.query("ROLLBACK"); return { error: "event_not_found" }; }
    const types = await client.query("SELECT * FROM ticket_types WHERE event_id=$1 AND active ORDER BY id", [eventId]);
    const type = typeId ? types.rows.find((t) => t.id === typeId) : types.rows.length === 1 ? types.rows[0] : null;
    if (!type) { await client.query("ROLLBACK"); return { error: "type_required" }; }
    const booked = await client.query(
      "SELECT COALESCE(SUM(quantity),0) AS count FROM bookings WHERE ticket_type_id=$1 AND status<>'cancelled'", [type.id]
    );
    const left = type.capacity - Number(booked.rows[0].count);
    if (quantity > left) { await client.query("ROLLBACK"); return { error: "not_enough_tickets", left }; }
    const booking = await client.query(
      `INSERT INTO bookings (event_id,attendee_id,quantity,total_amount,ticket_type_id)
       VALUES ($1,$2,$3,$4::numeric * $3::integer,$5) RETURNING *`,
      [eventId, attendeeId, quantity, type.price, type.id]
    );
    await client.query("COMMIT");
    return { booking: booking.rows[0] };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function listMyBookings(attendeeId) {
  const result = await pool.query(
    `SELECT b.*, e.title, e.event_date, e.venue, t.name AS ticket_type
     FROM bookings b JOIN events e ON e.id=b.event_id JOIN ticket_types t ON t.id=b.ticket_type_id
     WHERE b.attendee_id=$1 ORDER BY b.created_at DESC`, [attendeeId]
  );
  return result.rows;
}

export async function cancelBooking(bookingId, attendeeId) {
  const result = await pool.query(
    `UPDATE bookings b SET status='cancelled'
     WHERE b.id=$1 AND b.attendee_id=$2 AND b.status='pending'
       AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.booking_id=b.id AND p.status='confirmed')
     RETURNING b.*`, [bookingId, attendeeId]
  );
  return result.rows[0];
}

export async function deleteCancelledBooking(bookingId, attendeeId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const booking = await client.query(
      "SELECT id FROM bookings WHERE id=$1 AND attendee_id=$2 AND status='cancelled' FOR UPDATE",
      [bookingId, attendeeId]
    );
    if (!booking.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }
    // Remove related rows first so foreign key constraints do not block deletion.
    await client.query("DELETE FROM ticket_email_jobs WHERE booking_id=$1", [bookingId]);
    await client.query("DELETE FROM tickets WHERE booking_id=$1", [bookingId]);
    await client.query("DELETE FROM payments WHERE booking_id=$1 AND status<>'confirmed'", [bookingId]);
    await client.query("DELETE FROM bookings WHERE id=$1 AND attendee_id=$2 AND status='cancelled'", [bookingId, attendeeId]);
    await client.query("COMMIT");
    return { id: bookingId };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
