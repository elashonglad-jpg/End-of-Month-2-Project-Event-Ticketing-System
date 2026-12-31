import database from "../Db/database.js";

//get all upcoming events
export const getAllEvents = async (req, res) => {
    try {
        const result = await database.query(
            `SELECT e.id, e.title, e.description, e.event_date, e.venue,
                    e.capacity, e.ticket_price, e.tickets_sold, e.status,
                    u.fullname AS organiser
                FROM events e
                JOIN users u ON e.organiser_id = u.id
                WHERE e.status = 'upcoming' AND e.event_date >= NOW()
                ORDER BY e.event_date ASC`
        );

        const events = result.rows;

        return res.json(events);

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            error: "Could not get events"
        })
    }
};

//get one event
export const getOneEvent = async (req, res) => {
    try {
        const { id } = req.params;

        const result = await database.query(
            "SELECT * FROM events WHERE id = $1",
            [id]
        );
        const events = result.rows;

        if (events.length === 0) {
            return res.status(404).json({
                error: "Event not found"
            });
        }

        return res.json(events[0]);

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            error: "Could not get event"
        })

    }
};

//search and filter events
export const searchEvents = async (req, res) => {
    try {
        const { search, venue } = req.query;

        let sql = "SELECT * FROM events WHERE status = 'upcoming' AND event_date >= NOW()";

        const values = [];

        if (search) {
            values.push(`%${search}%`);

            sql += ` AND (title ILIKE $${values.length} OR description ILIKE $${values.length})`;
        }
        if (venue) {
            values.push(`%${venue}%`);

            sql += ` AND venue ILIKE $${values.length}`;
        }

        sql += " ORDER BY event_date ASC";

        const result = await database.query(sql, values);

        const events = result.rows;

        return res.json(events);

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            error: "Could not search events"
        });
    }
};

//create new event
export const addEvent = async (req, res) => {
    try {
        const {
            title,
            description,
            event_date,
            venue,
            capacity,
            ticket_price
        } = req.body;

        if (!title || !event_date || !venue || 
            capacity === undefined || ticket_price === undefined) {

                return res.status(400).json({
                    error: "Title, date, venue, capacity and ticket price are required"
                });
            }

            if (Number(capacity) <= 0 || Number(ticket_price) < 0) {
                return res.status(400).json({
                    error: "Capacity must be above zero and price cannot be negative"
                });
            }

            const result = await database.query(
                `INSERT INTO events
                (organiser_id, title, description, event_date, venue, capacity, ticket_price)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                RETURNING id`,
                [
                    req.user.id,
                    title,
                    description || null,
                    event_date,
                    venue,
                    Number(capacity),
                    Number(ticket_price)
                ]
            );

            return res.status(201).json({
                message: "Event created successfully",
                eventId: result.rows[0].id
            });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            error: "Could not create event"
        });
    }
};

//Update event
export const updateEvent = async (req, res) => {
    try {
        const { id } = req.params;

        const {
            title,
            description,
            event_date,
            venue,
            capacity,
            ticket_price,
            status
        } = req.body;

        const result = await database.query(
            "SELECT * FROM events WHERE id = $1 AND organiser_id = $2",
            [id, req.user.id]
        );

        const events = result.rows;

        if (events.length === 0) {
            return res.status(404).json({
                error: "Event not found or you do not own this event"
            })
        }

        const event = events[0];

        const newCapacity = capacity === undefined
            ? event.capacity
            : Number(capacity);

            if (newCapacity < event.tickets_sold || newCapacity <=0) {
                return res.status(400).json({
                    error:"Capacity cannot be less than tickets already sold"
                })
            }

            await database.query(
                `UPDATE events
                SET title = $1,
                    description = $2,
                    event_date = $3,
                    venue = $4,
                    capacity = $5,
                    ticket_price = $6,
                    status = $7
                WHERE id = $8 AND organiser_id = $9`,
                [
                    title ?? event.title,
                    description ?? event.description,
                    event_date ?? event.event_date,
                    venue ?? event.venue,
                    newCapacity,
                    ticket_price === undefined
                        ? event.ticket_price
                        : Number(ticket_price),
                    status ?? event.status,
                    id,
                    req.user.id
                ]
            );

            return res.json({
                Message: "Event updated successfully"
            });

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            error: "Could not update event"
        })
    }
};

//deleted event
export const deleteEvent = async (req, res) =>{
    try {
        const { id } = req.params;

        const result = await database.query(
            "SELECT id FROM  events WHERE id = $1 AND organiser_id = $2",
            [id, req.user.id]
        );

        const events = result.rows;

        if (events.length === 0) {
            return res.status(404).json({
                error: "Event not found or you do not own this event"
            })
        }

        const bookingResult = await database.query(
            "SELECT id FROM bookings WHERE event_id = $1 AND status = 'confirmed'",
            [id]
        )

        const bookings = bookingResult.rows;

        if (bookings.length > 0) {
            return res.status(409).json({
                error: "Cannot delete an event with confirmed bookings. Cancel it instead."
            })
        }

        await database.query(
            "DELETE FROM events WHERE id = $1 AND organiser_id = $2",
            [id, req.user.id]
        );

        return res.json({
            Message: "Event deleted successfully"
        })

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            error: "Could not delete event"
        });
        
    }
};