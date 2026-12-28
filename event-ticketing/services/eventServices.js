import pool from "../Db/database.js";

// Search upcoming events and include the remaining tickets for each type.
export async function listEvents(search = "", venue = "", date = "") {
  const result = await pool.query(
    `SELECT e.*, u.name AS organiser_name,
       e.capacity - COALESCE((SELECT SUM(b.quantity) FROM bookings b
         WHERE b.event_id=e.id AND b.status <> 'cancelled'), 0) AS tickets_left,
       COALESCE((SELECT json_agg(json_build_object(
         'id', t.id, 'name', t.name, 'price', t.price, 'capacity', t.capacity,
         'available', t.capacity - COALESCE((SELECT SUM(b.quantity) FROM bookings b
           WHERE b.ticket_type_id=t.id AND b.status <> 'cancelled'), 0)) ORDER BY t.id)
         FROM ticket_types t WHERE t.event_id=e.id AND t.active), '[]'::json) AS ticket_types
     FROM events e JOIN users u ON u.id=e.organiser_id
     WHERE e.event_date >= NOW() AND ($1='' OR e.title ILIKE '%' || $1 || '%')
       AND ($2='' OR e.venue ILIKE '%' || $2 || '%')
       AND ($3='' OR (e.event_date >= NULLIF($3,'')::date AND e.event_date < NULLIF($3,'')::date + INTERVAL '1 day'))
     ORDER BY e.event_date`, [search, venue, date]
  );
  return result.rows;
}

async function saveTypes(client, eventId, types) {
  const current = await client.query("SELECT * FROM ticket_types WHERE event_id=$1 FOR UPDATE", [eventId]);
  const activeCount = current.rows.filter((type) => type.active).length;
  if (types.length > Math.max(6, activeCount)) throw new Error("A maximum of six ticket types is allowed.");
  const existing = new Map(current.rows.map((type) => [type.id, type]));
  const kept = new Set();
  for (const type of types) {
    if (type.id) {
      if (!existing.has(type.id) || kept.has(type.id)) throw new Error("Invalid ticket type.");
      kept.add(type.id);
      const booked = await client.query("SELECT COALESCE(SUM(quantity),0) AS count FROM bookings WHERE ticket_type_id=$1 AND status <> 'cancelled'", [type.id]);
      if (type.capacity < Number(booked.rows[0].count)) throw new Error("Capacity cannot be below existing bookings.");
      await client.query("UPDATE ticket_types SET name=$1, price=$2, capacity=$3, active=TRUE WHERE id=$4", [type.name, type.price, type.capacity, type.id]);
    } else {
      await client.query("INSERT INTO ticket_types (event_id,name,price,capacity) VALUES ($1,$2,$3,$4)", [eventId, type.name, type.price, type.capacity]);
    }
  }
  for (const type of current.rows) {
    if (kept.has(type.id) || !type.active) continue;
    const booked = await client.query("SELECT 1 FROM bookings WHERE ticket_type_id=$1 AND status <> 'cancelled' LIMIT 1", [type.id]);
    if (booked.rowCount) throw new Error("A ticket type with bookings cannot be removed.");
    await client.query("UPDATE ticket_types SET active=FALSE WHERE id=$1", [type.id]);
  }
}

export async function createEvent(data) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO events (organiser_id,title,description,event_date,venue,ticket_price,capacity)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [data.organiserId,data.title,data.description || "",data.eventDate,data.venue,data.price,data.capacity]
    );
    await saveTypes(client, result.rows[0].id, data.ticketTypes);
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function updateEvent(id, organiserId, data) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `UPDATE events SET title=$1,description=$2,event_date=$3,venue=$4,ticket_price=$5,capacity=$6
       WHERE id=$7 AND organiser_id=$8 RETURNING *`,
      [data.title,data.description || "",data.eventDate,data.venue,data.price,data.capacity,id,organiserId]
    );
    if (!result.rows[0]) { await client.query("ROLLBACK"); return undefined; }
    await saveTypes(client, id, data.ticketTypes);
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function deleteEvent(id, organiserId) {
  const result = await pool.query("DELETE FROM events WHERE id=$1 AND organiser_id=$2 RETURNING id", [id, organiserId]);
  return result.rowCount > 0;
}
