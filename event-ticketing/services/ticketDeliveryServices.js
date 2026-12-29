import pool from "../Db/database.js";
import { randomUUID } from "node:crypto";

// Create tickets and an email job together, once a booking is paid.
export async function prepareTicketDelivery(bookingId) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const locked = await client.query(
      "SELECT id, quantity FROM bookings WHERE id=$1 AND status='paid' FOR UPDATE", [bookingId]
    );
    if (!locked.rows[0]) {
      await client.query("ROLLBACK");
      return false;
    }
    const result = await client.query(
      `SELECT b.id, b.quantity, u.email, e.title, e.event_date, e.venue
       FROM bookings b JOIN users u ON u.id=b.attendee_id
       JOIN events e ON e.id=b.event_id
       WHERE b.id=$1
         AND b.id IN (SELECT booking_id FROM payments WHERE status='confirmed')`, [bookingId]
    );
    const booking = result.rows[0];
    if (!booking) {
      await client.query("ROLLBACK");
      return false;
    }
    const existing = await client.query("SELECT ticket_code FROM tickets WHERE booking_id=$1 ORDER BY id", [bookingId]);
    const codes = existing.rows.map((ticket) => ticket.ticket_code);
    while (codes.length < booking.quantity) {
      const code = randomUUID();
      await client.query("INSERT INTO tickets (booking_id, ticket_code) VALUES ($1,$2)", [bookingId, code]);
      codes.push(code);
    }
    const message = [
      `Your tickets for ${booking.title}`,
      `Date: ${new Date(booking.event_date).toLocaleString()}`,
      `Venue: ${booking.venue}`,
      "Ticket codes:",
      ...codes
    ].join("\n");
    await client.query(
      `INSERT INTO ticket_email_jobs (booking_id, recipient, subject, message)
       VALUES ($1,$2,$3,$4) ON CONFLICT (booking_id) DO NOTHING`,
      [bookingId, booking.email, `Your tickets for ${booking.title}`, message]
    );
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function preparePendingTicketDeliveries() {
  const result = await pool.query(
    `SELECT b.id FROM bookings b WHERE b.status='paid'
     AND b.id IN (SELECT booking_id FROM payments WHERE status='confirmed')
     AND b.id NOT IN (SELECT booking_id FROM ticket_email_jobs)`
  );
  for (const booking of result.rows) await prepareTicketDelivery(booking.id);
}
