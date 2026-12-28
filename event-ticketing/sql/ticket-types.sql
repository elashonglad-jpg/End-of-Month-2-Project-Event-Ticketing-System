-- Run after schema.sql. Existing events and bookings get a Standard ticket type.
BEGIN;
CREATE TABLE IF NOT EXISTS ticket_types (
  id SERIAL PRIMARY KEY,
  event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL,
  price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (event_id, name)
);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ticket_type_id INTEGER REFERENCES ticket_types(id);
INSERT INTO ticket_types (event_id, name, price, capacity)
SELECT e.id, 'Standard', e.ticket_price, e.capacity FROM events e
WHERE NOT EXISTS (SELECT 1 FROM ticket_types t WHERE t.event_id=e.id);
UPDATE bookings b SET ticket_type_id=t.id FROM ticket_types t
WHERE b.ticket_type_id IS NULL AND t.event_id=b.event_id AND t.name='Standard';
ALTER TABLE bookings ALTER COLUMN ticket_type_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS bookings_ticket_type_idx ON bookings(ticket_type_id);
COMMIT;
