import database from "../Db/database.js";

//get dashboard statisticts for one event owned by organiser
export const getMyEventsDashboard = async (req, res) => {
    try {
        const { id } = req.params;

        const result = await database.query(
            `SELECT id, title, capacity, tickets_sold
            FROM events
            WHERE id = $1 AND organiser_id = $2`,
            [id, req.user.id]
        );

        const events = result.rows;

        if (events.length === 0) {
            return res.status(404).json({
                error: "Event not found or you do not own this event"
            })
        }

        const event = events[0];

        const salesResult = await database.query(
            `SELECT
                COUNT(DISTINCT b.id) AS bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN b.status = 'confirmed' THEN b.quantity
                            ELSE 0
                        END
                    ), 0
                ) AS tickets_sold,
                COALESCE(
                    SUM(
                        CASE
                            WHEN p.status = 'success' THEN p.amount
                            ELSE 0
                        END
                    ), 0
                ) AS revenue
            FROM bookings b
            LEFT JOIN payments p ON p.booking_id = b.id
            WHERE b.event_id = $1`,
            [id]
        );

        const sales = salesResult.rows;

        const checkinsResult = await database.query(
            `SELECT COUNT (*) AS check_ins
            FROM tickets
            WHERE event_id = $1 AND status = 'used'`,
            [id]
        );

        const checkins = checkinsResult.rows;

        return res.json({
            event:event.title,
            capacity: event.capacity,
            ticketsSold: Number(sales[0].tickets_sold),
            remainingCapacity:Number(event.capacity) - Number(sales[0].tickets_sold),
            bookings: Number(sales[0].bookings),
            revenue: Number(sales[0].revenue),
            checkIns: Number(checkins[0].check_ins)
        })

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            error: "Could not get event dashboard"
        });
        
    }
};

//get dashboard for all organiser events
export const getAllMyEventsDashboard = async (req, res) => {
    try {
       const result = await database.query(
                   `SELECT
                       e.id,
                       e.title,
                       e.capacity,
                       e.tickets_sold,
                       (e.capacity - e.tickets_sold) AS remaining_capacity,
       
                       COALESCE(
                           (
                               SELECT SUM(p.amount)
                               FROM bookings b
                               JOIN payments p ON p.booking_id = b.id
                               WHERE b.event_id = e.id
                               AND p.status = 'success'
                           ), 0
                       ) AS revenue,
       
                       (
                           SELECT COUNT(*)
                           FROM tickets t
                           WHERE t.event_id = e.id
                           AND t.status = 'used'
                       ) AS check_ins
       
                    FROM events e
                    WHERE e.organiser_id = $1
                    ORDER BY e.created_at DESC`,
                   [req.user.id]
               );
       
               const events = result.rows;
       
               return res.json(events);
       
           } catch (error) {
               console.error(error);
       
               return res.status(500).json({
                   error: "Could not get dashboard"
               });
           }
       };
       