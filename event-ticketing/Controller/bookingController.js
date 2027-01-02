import { createBooking, listMyBookings, cancelBooking, deleteCancelledBooking } from "../services/bookingServices.js";

export async function addBooking(req, res) {
  const eventId = Number(req.body.event_id); const quantity = Number(req.body.quantity);
  if (!Number.isInteger(eventId) || eventId < 1 || !Number.isInteger(quantity) || quantity < 1) return res.status(400).json({ error: "Enter a valid event_id and quantity." });
  try {
    const typeId = req.body.ticket_type_id == null ? undefined : Number(req.body.ticket_type_id);
    if (typeId !== undefined && (!Number.isInteger(typeId) || typeId < 1)) return res.status(400).json({ error: "Choose a valid ticket type." });
    const result = await createBooking(req.user.id, eventId, quantity, typeId);
    if (result.error === "type_required") return res.status(400).json({ error: "Choose a ticket type for this event." });
    if (result.error === "event_not_found") return res.status(404).json({ error: "Event not found." });
    if (result.error === "not_enough_tickets") return res.status(409).json({ error: `Only ${result.left} tickets are left.` });
    return res.status(201).json({ message: "Booking created. Complete payment to receive tickets.", booking: result.booking });
  } catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not create booking." }); }
}

export async function getMyBookings(req, res) {
  try { return res.json({ bookings: await listMyBookings(req.user.id) }); }
  catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not get bookings." }); }
}

export async function cancelMyBooking(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Enter a valid booking id." });
  try {
    const booking = await cancelBooking(id, req.user.id);
    if (!booking) return res.status(404).json({ error: "Pending booking not found." });
    return res.json({ message: "Booking cancelled.", booking });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ error: "Could not cancel booking." });
  }
}

export async function removeCancelledBooking(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Enter a valid booking id." });
  try {
    const booking = await deleteCancelledBooking(id, req.user.id);
    if (!booking) return res.status(404).json({ error: "Cancelled booking not found." });
    return res.json({ message: "Cancelled booking deleted." });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ error: "Could not delete booking." });
  }
}
