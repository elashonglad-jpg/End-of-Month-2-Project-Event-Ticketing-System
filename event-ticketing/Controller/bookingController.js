import database from "../Db/database.js"

//book tickets
export const addBooking = async (req, res) => {
    const connection = await database.getConnection();

    try {
        const { event_id, quantity } = req.body;
        const ticketQuantity = Number(quantity)

        if(!event_id || !Number.isInteger(ticketQuantity) || ticketQuantity <=0 ) {
            return res.status(400).json({ error: "A valid event_id and quantity are required"})
        }
        
    } catch (error) {
        
    }
}