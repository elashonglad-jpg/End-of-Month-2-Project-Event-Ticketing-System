import pool from "../Db/database.js";

//get tickets belonging to logged-in attendee
export const getMyTickets = async (req, res) => {
    try {
        //fetch attendee tickets joined with event details
        const result = await pool.query(
            `SELECT t.id, t.ticket_code, t.status, t.checked_in_at,
                    e.title, e.event_date, e.venue
             FROM tickets t
             JOIN events e ON t.event_id = e.id
             WHERE t.attendee_id = $1
             ORDER BY e.event_date ASC`,
            [req.user.id]
        );
        //return list of tickets
        return res.json(result.rows);
    } catch (error) {
        //log database error and return server error response
        console.error("Error getting tickets:", error);
        return res.status(500).json({ error: "Could not get tickets" });
    }
};

//verify ticket code for an event organiser
export const verifyTicket = async (req, res) => {
    try {
        //read ticket code from request body
        const { ticket_code } = req.body ??{};
        console.log("Checking ticket code:", ticket_code);
        //check that ticket code was provided
        if (!ticket_code) {
            return res.status(400).json({ error: "Ticket code is required" });
        }
        //find ticket along with event organiser and attendee name
        const result = await pool.query(
            `SELECT t.*, e.title, e.organiser_id, u.fullname AS attendee_name
             FROM tickets t
             JOIN events e ON t.event_id = e.id
             JOIN users u ON t.attendee_id = u.id
             WHERE t.ticket_code = $1`,
            [ticket_code]
        );
        //stop if no matching ticket exists
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "Invalid ticket code" });
        }
        //pick the matched ticket record
        const ticket = result.rows[0];
        //make sure logged-in user owns the event
        if (ticket.organiser_id !== req.user.id) {
            return res.status(403).json({ error: "You do not own this event" });
        }
        //block tickets that were already scanned
        if (ticket.status === "used") {
            return res.status(409).json({ error: "Ticket has already been used" });
        }
        //mark valid ticket as used and record check-in time
        const updated = await pool.query(
            `UPDATE tickets
             SET status = 'used', checked_in_at = NOW()
             WHERE id = $1 AND status = 'valid'
             RETURNING status, checked_in_at`,
            [ticket.id]
        );
        //handle case where ticket status changed before update ran
        if (updated.rows.length === 0) {
            return res.status(409).json({ error: "Ticket could not be verified" });
        }
        //return verified ticket summary
        return res.json({
            message: "Ticket verified successfully",
            ticket: {
                ticket_code: ticket.ticket_code,
                attendee: ticket.attendee_name,
                event: ticket.title,
                status: updated.rows[0].status,
                checked_in_at: updated.rows[0].checked_in_at
            }
        });
    } catch (error) {
        //log database error and return server error response
       // console.error("Error verifying ticket:", error);
        console.log("Error verifying ticket:", error.code, error.message);
        return res.status(500).json({ error: "Could not verify ticket" });
    }
};
