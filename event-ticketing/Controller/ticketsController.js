import { listMyTickets, checkInTicket } from "../services/ticketServices.js";

export async function getMyTickets(req, res) {
  try { return res.json({ tickets: await listMyTickets(req.user.id) }); }
  catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not get tickets." }); }
}

// The older route returns a list directly.
export async function getMyTicketsLegacy(req, res) {
  try { return res.json(await listMyTickets(req.user.id)); }
  catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not get tickets." }); }
}

export async function checkIn(req, res) {
  const code = req.body.ticket_code;
  if (typeof code !== "string" || !code.trim()) return res.status(400).json({ error: "Enter a ticket_code." });
  try {
    const ticket = await checkInTicket(code.trim(), req.user.id);
    if (!ticket) return res.status(404).json({ error: "Ticket not found, already used, unpaid, or not for your event." });
    return res.json({ message: "Ticket checked in.", ticket });
  } catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not check in ticket." }); }
}
