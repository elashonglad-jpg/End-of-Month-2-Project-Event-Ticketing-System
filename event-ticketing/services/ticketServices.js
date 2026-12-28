import pool from "../Db/database.js";
import { randomUUID } from "node:crypto";

export async function listMyTickets(userId) {
  const result = await pool.query(
    `SELECT t.id, t.ticket_code, t.checked_in_at,
       CASE WHEN t.checked_in_at IS NULL THEN 'valid' ELSE 'used' END AS status,
       e.title, e.event_date, e.venue
     FROM tickets t JOIN bookings b ON b.id=t.booking_id JOIN events e ON e.id=b.event_id
     WHERE b.attendee_id=$1 AND b.status='paid' ORDER BY e.event_date`, [userId]
  );
  return result.rows;
}

export async function issueTickets(bookingId, quantity) {
  const tickets = [];
  for (let i = 0; i < quantity; i++) {
    const code = randomUUID();
    const result = await pool.query("INSERT INTO tickets (booking_id,ticket_code) VALUES ($1,$2) RETURNING *", [bookingId, code]);
    tickets.push(result.rows[0]);
  }
  return tickets;
}

export async function checkInTicket(code, organiserId) {
  const result = await pool.query(
    `UPDATE tickets t SET checked_in_at=NOW()
     FROM bookings b, events e, users u
     WHERE t.booking_id=b.id AND b.event_id=e.id AND u.id=b.attendee_id
       AND e.organiser_id=$2 AND t.ticket_code=$1 AND b.status='paid'
       AND t.checked_in_at IS NULL
     RETURNING t.id, t.ticket_code, t.checked_in_at, 'used' AS status,
       e.title AS event, u.name AS attendee`, [code, organiserId]
  );
  return result.rows[0];
}
