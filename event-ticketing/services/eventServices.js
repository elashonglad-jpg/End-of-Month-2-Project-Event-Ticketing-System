import pool from "../Db/database.js";

// List events. Search is optional.
export async function listEvents(search = "", venue = "", date = "") {
  const result = await pool.query(
    `SELECT e.*, u.name AS organiser_name,
       e.capacity - COALESCE((SELECT SUM(b.quantity) FROM bookings b
         WHERE b.event_id = e.id AND b.status <> 'cancelled'), 0) AS tickets_left
     FROM events e JOIN users u ON u.id = e.organiser_id
     WHERE e.event_date >= NOW() AND ($1 = '' OR e.title ILIKE '%' || $1 || '%')
       AND ($2 = '' OR e.venue ILIKE '%' || $2 || '%')
       AND ($3 = '' OR (e.event_date >= NULLIF($3, '')::date AND e.event_date < NULLIF($3, '')::date + INTERVAL '1 day'))
     ORDER BY e.event_date`, [search, venue, date]
  );
  return result.rows;
}

export async function createEvent(data) {
  const result = await pool.query(
    `INSERT INTO events (organiser_id, title, description, event_date, venue, ticket_price, capacity)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [data.organiserId, data.title, data.description || "", data.eventDate, data.venue, data.price, data.capacity]
  );
  return result.rows[0];
}

export async function updateEvent(id, organiserId, data) {
  const result = await pool.query(
    `UPDATE events SET title=$1, description=$2, event_date=$3, venue=$4, ticket_price=$5, capacity=$6
     WHERE id=$7 AND organiser_id=$8 RETURNING *`,
    [data.title, data.description || "", data.eventDate, data.venue, data.price, data.capacity, id, organiserId]
  );
  return result.rows[0];
}

export async function deleteEvent(id, organiserId) {
  const result = await pool.query("DELETE FROM events WHERE id=$1 AND organiser_id=$2 RETURNING id", [id, organiserId]);
  return result.rowCount > 0;
}
