import database from "../Db/database.js"

//book tickets
export const addBooking = async (req, res) => {
    const connection = await database.connect();

    try {
        const { event_id, quantity } = req.body;
        const ticketQuantity = Number(quantity);

        if (!event_id || !Number.isInteger(ticketQuantity) || ticketQuantity <= 0) {
            return res.status(400).json({
                error: "A valid event_id and quantity are required"
            })
        }

        await connection.query("BEGIN")

        //lock event row so two bookings cannot take the same remaining tickets
        const result = await connection.query(
            "SELECT * FROM events WHERE id = $1 AND status = 'upcoming' FOR UPDATE",
            [event_id]
        );

        const events = result.rows;

        if (events.length === 0) {
            await connection.query("ROLLBACK");

            return res.status(404).json({
                error: "Event not found or unavailable"
            });
        }

        const event = events[0];

        const remainingTickets = Number(event.capacity) - Number(event.tickets_sold);

        if (ticketQuantity > remainingTickets) {
            await connection.query("ROLLBACK");

            return res.status(400).json({
                error: "Not enough tickets remaining"
            });
        }

        const totalAmount = Number(event.ticket_price) * ticketQuantity;

        const bookingResult = await connection.query(
            `INSERT INTO bookings
            (attendee_id, event_id, quantity, total_amount, status)
            VALUES ($1, $2, $3, $4, 'pending')
            RETURNING id`,
            [req.user.id, event_id, ticketQuantity, totalAmount]
        );

        await connection.query(
            "UPDATE events SET tickets_sold = tickets_sold + $1 WHERE id = $2",
        [ticketQuantity, event_id]
        );

        await connection.query("COMMIT");

        return res.status(201).json({
            Message: "Booking created. Complete payment to receive your ticket.",
            bookingId: bookingResult.rows[0].id,
            quantity: ticketQuantity,
            totalAmount
        });

    } catch (error) {
        await connection.query("ROLLBACK");

        console.error(error);

        return res.status(500).json({
            error:"Could not create booking"
        })
   
    } finally {
        connection.release();
    }
};

//get attendee bookings
export const getMyBookings = async (req, res) => {
    try {
        const result = await database.query(
            `SELECT b.*, e.title, e.event_date, e.venue
            FROM bookings b
            JOIN events e ON b.event_id = e.id
            WHERE b.attendee_id = $1
            ORDER BY b.created_at DESC`,
            [req.user.id]
        );

        const booking = result.rows;

        return res.json(booking);

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            error: "Could not get bookings"
        });
        
    }
}

//get one booking
export const getOneBooking = async (req, res) => {
    try {
        const { id } = req.params;

        const result = await database.query(
            `SELECT b.*, e.title, e.event_date, e.venue
            FROM bookings b
            JOIN events e ON b.event_id = e.id
            WHERE b.id = $1 AND b.attendee_id = $2`,
            [id, req.user.id]
        )

        const bookings = result.rows;

        if (bookings.length === 0) {
            return res.status(404).json({
                error: "Booking not found"
            });
        }
        return res.json(bookings[0]);

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            error: "Could not get booking"
        })
        
    }
};

//cancel pending booking
export const cancelBooking = async (req, res) => {
    const connection = await database.connect();

    try {
        const { id } = req.params;

        await connection.query("BEGIN")

        const result = await connection.query(
            "SELECT * FROM bookings WHERE id = $1 AND attendee_id = $2 FOR UPDATE",
            [id, req.user.id]
        );

        const bookings = result.rows;

        if (bookings.length === 0) {
            await connection.query("ROLLBACK");

            return res.status(404).json({
                error: "Booking  not found"
            });
        }

        const booking = bookings[0];

        if (booking.status !== "pending") {
            await connection.query("ROLLBACK");

            return res.status(400).json({
                error: "Only pending bookings can be cancelled"
            })
        }

        await connection.query(
            "UPDATE bookings SET status = 'cancelled' WHERE id = $1",
            [id]
        );

        await connection.query(
            "UPDATE events SET tickets_sold = tickets_sold - $1 WHERE id = $2",
            [booking.quantity, booking.event_id]
        )

        await connection.query("COMMIT");

        return res.json({
            Message: "Booking cancelled successfully"
        });

    } catch (error) {
        await connection.query("ROLLBACK");

        console.error(error);

        return res.status(500).json({
            error: "Could not cancel booking"
        });
        
    } finally {
        connection.release();
    }
}