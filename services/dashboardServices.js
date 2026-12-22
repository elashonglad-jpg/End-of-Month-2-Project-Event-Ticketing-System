import pool from "../Db/database.js";

export async function getEventDashboard(eventId, organiserId) {
  const result = await pool.query(
    `SELECT e.id, e.title, e.capacity,
       COALESCE(SUM(b.quantity) FILTER (WHERE b.status='paid'),0) AS tickets_sold,
       COALESCE(SUM(b.total_amount) FILTER (WHERE b.status='paid'),0) AS revenue,
       (SELECT COUNT(*) FROM tickets t JOIN bookings b2 ON b2.id=t.booking_id
          WHERE b2.event_id=e.id AND t.checked_in_at IS NOT NULL) AS check_ins
     FROM events e LEFT JOIN bookings b ON b.event_id=e.id
     WHERE e.id=$1 AND e.organiser_id=$2 GROUP BY e.id`, [eventId, organiserId]
  );
  return result.rows[0];
}
