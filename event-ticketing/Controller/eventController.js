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

export async function createEventController(req, res) {
  const { title, description, event_date, venue, ticket_price, capacity } = req.body;
  const price = Number(ticket_price); const seats = Number(capacity); const time = Date.parse(event_date);
  if (!title?.trim() || !venue?.trim() || !Number.isFinite(time) || !Number.isFinite(price) || price < 0 || !Number.isInteger(seats) || seats < 1) {
    return res.status(400).json({ error: "Add a title, valid date, venue, price, and positive capacity." });
  }
  try { const event = await createEvent({ organiserId: req.user.id, title: title.trim(), description, eventDate: new Date(time).toISOString(), venue: venue.trim(), price, capacity: seats }); return res.status(201).json({ event }); }
  catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not create event." }); }
}

export async function updateEventController(req, res) {
  try { const event = await updateEvent(Number(req.params.id), req.user.id, req.body); if (!event) return res.status(404).json({ error: "Event not found." }); return res.json({ event }); }
  catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not update event." }); }
}

export async function deleteEventController(req, res) {
  try { const deleted = await deleteEvent(Number(req.params.id), req.user.id); if (!deleted) return res.status(404).json({ error: "Event not found." }); return res.json({ message: "Event deleted." }); }
  catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not delete event." }); }
}
