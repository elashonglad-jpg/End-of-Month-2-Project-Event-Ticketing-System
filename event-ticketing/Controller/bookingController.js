import { createBooking, listMyBookings } from "../services/bookingServices.js";

export async function addBooking(req, res) {
  const eventId = Number(req.body.event_id); const quantity = Number(req.body.quantity);
  if (!Number.isInteger(eventId) || eventId < 1 || !Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ error: "Enter a valid event_id and quantity." });
  try {
    const result = await createBooking(req.user.id, eventId, quantity);
    if (result.error === "event_not_found") return res.status(404).json({ error: "Event not found." });
    if (result.error === "not_enough_tickets") return res.status(409).json({ error: `Only ${result.left} tickets are left.` });
    return res.status(201).json({ message: "Booking created. Complete payment to receive tickets.", booking: result.booking });
  } catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not create booking." }); }
}

export async function getMyBookings(req, res) {
  try { return res.json({ bookings: await listMyBookings(req.user.id) }); }
  catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not get bookings." }); }
}
