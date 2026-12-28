import { listEvents, createEvent, updateEvent, deleteEvent } from "../services/eventServices.js";

export async function getAllEvents(req, res) {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const venue = typeof req.query.venue === "string" ? req.query.venue.trim() : "";
  const date = typeof req.query.date === "string" ? req.query.date : "";
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) {
    return res.status(400).json({ error: "Enter a valid date." });
  }
  try { return res.json({ events: await listEvents(search, venue, date) }); }
  catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not get events." }); }
}

// Accept a list of ticket types, or one Standard type from an older form.
function readEvent(body, maxTypes = 6) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const venue = typeof body.venue === "string" ? body.venue.trim() : "";
  const time = Date.parse(body.event_date || body.eventDate);
  if (!title || !venue || !Number.isFinite(time)) return null;
  const input = body.ticket_types || body.ticketTypes || [{ name: "Standard", price: body.ticket_price ?? body.price, capacity: body.capacity }];
  if (!Array.isArray(input) || !input.length || input.length > maxTypes) return null;
  const types = input.map((type) => ({
    id: type.id ? Number(type.id) : undefined,
    name: typeof type.name === "string" ? type.name.trim() : "",
    price: Number(type.price), capacity: Number(type.capacity)
  }));
  if (types.some((t) => !t.name || t.name.length > 80 || !Number.isFinite(t.price) || t.price < 0 || !Number.isInteger(t.capacity) || t.capacity < 1 || (t.id !== undefined && (!Number.isInteger(t.id) || t.id < 1)))) return null;
  if (new Set(types.map((t) => t.name.toLowerCase())).size !== types.length) return null;
  return { title, venue, description: typeof body.description === "string" ? body.description.trim() : "",
    eventDate: new Date(time).toISOString(), ticketTypes: types,
    price: Math.min(...types.map((t) => t.price)), capacity: types.reduce((sum, t) => sum + t.capacity, 0) };
}

export async function createEventController(req, res) {
  const data = readEvent(req.body);
  if (!data) return res.status(400).json({ error: "Enter event details and valid ticket types, prices and quantities." });
  try { const event = await createEvent({ ...data, organiserId: req.user.id }); return res.status(201).json({ event }); }
  catch (error) { console.error(error.message); return res.status(400).json({ error: "Could not save ticket types. Check the names and quantities." }); }
}

export async function updateEventController(req, res) {
  const data = readEvent(req.body, 20);
  if (!data) return res.status(400).json({ error: "Enter event details and valid ticket types, prices and quantities." });
  try {
    const event = await updateEvent(Number(req.params.id), req.user.id, data);
    if (!event) return res.status(404).json({ error: "Event not found." });
    return res.json({ event });
  } catch (error) {
    console.error(error.message);
    return res.status(409).json({ error: "Could not update ticket types. Types with bookings cannot be removed or reduced below booked quantities." });
  }
}

export async function deleteEventController(req, res) {
  try { const deleted = await deleteEvent(Number(req.params.id), req.user.id); if (!deleted) return res.status(404).json({ error: "Event not found." }); return res.json({ message: "Event deleted." }); }
  catch (error) { console.error(error.message); return res.status(409).json({ error: "Event could not be deleted. It may have bookings." }); }
}
