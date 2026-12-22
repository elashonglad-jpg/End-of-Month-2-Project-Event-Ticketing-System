import { getEventDashboard } from "../services/dashboardServices.js";

export async function getDashboardStats(req, res) {
  const eventId = Number(req.params.eventId);
  if (!Number.isInteger(eventId) || eventId < 1) return res.status(400).json({ error: "Enter a valid event id." });
  try {
    const stats = await getEventDashboard(eventId, req.user.id);
    if (!stats) return res.status(404).json({ error: "Event not found." });
    stats.tickets_remaining = Number(stats.capacity) - Number(stats.tickets_sold);
    return res.json({ stats });
  } catch (error) { console.error(error.message); return res.status(500).json({ error: "Could not get dashboard." }); }
}
