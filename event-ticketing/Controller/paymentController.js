import database from "../Db/database.js";
import crypto from "crypto";

// Get access token from Safaricom
const getMpesaToken = async () => {
    const baseUrl = process.env.MPESA_ENV === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";

    const credentials = Buffer.from(
        `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
    ).toString("base64");

    const response = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
        headers: { Authorization: `Basic ${credentials}` }
    });

    const data = await response.json();
    if (!response.ok || !data.access_token) {
        throw new Error("Could not get M-pesa access token");
    }

    return { token: data.access_token, baseUrl };
};

// Start M-pesa payment
export const initiatePayment = async (req, res) => {
    try {
        const { booking_id, phone } = req.body;
        if (!booking_id || !phone) {
            return res.status(400).json({
                error: "Booking Id and phone number are required"
            });
        }

        const result = await database.query(
            `SELECT b.*, p.id AS payment_id
             FROM bookings b
             LEFT JOIN payments p ON p.booking_id = b.id
             WHERE b.id = $1 AND b.attendee_id = $2`,
            [booking_id, req.user.id]
        );

        const bookings = result.rows;
        if (bookings.length === 0) {
            return res.status(404).json({ error: "Booking not found" });
        }

        const booking = bookings[0];
        if (booking.status !== "pending" || booking.payment_id) {
            return res.status(400).json({
                error: "Booking is not available for payment"
            });
        }

        if (!process.env.MPESA_CONSUMER_KEY ||
            !process.env.MPESA_CONSUMER_SECRET ||
            !process.env.MPESA_SHORTCODE ||
            !process.env.MPESA_PASSKEY ||
            !process.env.MPESA_CALLBACK_URL) {
            return res.status(503).json({
                error: "M-pesa settings are not configured in .env"
            });
        }

        const { token, baseUrl } = await getMpesaToken();
        const timestamp = new Date().toISOString()
            .replace(/[-T:.Z]/g, "")
            .slice(0, 14);

        const password = Buffer.from(
            `${process.env.MPESA_SHORTCODE}${process.env.MPESA_PASSKEY}${timestamp}`
        ).toString("base64");

        const amount = Math.max(1, Math.round(Number(booking.total_amount)));
        const formattedPhone = phone.replace(/\D/g, "").replace(/^0/, "254");

        if (!/^254[17]\d{8}$/.test(formattedPhone)) {
            return res.status(400).json({
                error: "Enter a valid Kenyan phone number"
            });
        }

        const payload = {
            BusinessShortCode: process.env.MPESA_SHORTCODE,
            Password: password,
            Timestamp: timestamp,
            TransactionType: process.env.MPESA_TRANSACTION_TYPE || "CustomerPayBillOnline",
            Amount: amount,
            PartyA: formattedPhone,
            PartyB: process.env.MPESA_SHORTCODE,
            PhoneNumber: formattedPhone,
            CallBackURL: process.env.MPESA_CALLBACK_URL,
            AccountReference: `BOOKING${booking_id}`,
            TransactionDesc: "Event ticket payment"
        };

        const response = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
        });

        const mpesaResponse = await response.json();

        if (!response.ok) {
            return res.status(response.status).json({
                error: mpesaResponse.errorMessage || "Could not initiate M-pesa payment"
            });
        }

        if (!mpesaResponse.CheckoutRequestID) {
            return res.status(502).json({
                error: "M-pesa did not return a checkout request"
            });
        }

        await database.query(
            `INSERT INTO payments
             (booking_id, amount, status, checkout_request_id)
             VALUES ($1, $2, 'pending', $3)`,
            [booking_id, amount, mpesaResponse.CheckoutRequestID]
        );

        return res.status(200).json({
            message: "M-pesa payment request sent",
            data: mpesaResponse
        });
    } catch (error) {
        console.error("Payment initiation error:", error);
        return res.status(500).json({
            error: error.message || "Could not initiate M-pesa payment"
        });
    }
};

// Receive M-PESA callback
export const mpesaCallback = async (req, res) => {
    const connection = await database.connect();

    try {
        const callback = req.body?.Body?.stkCallback;

        if (!callback) {
            await connection.query("ROLLBACK");
            return res.status(400).json({ error: "Invalid callback data" });
        }

        await connection.query("BEGIN");

        const result = await connection.query(
            "SELECT * FROM payments WHERE checkout_request_id = $1 FOR UPDATE",
            [callback.CheckoutRequestID]
        );

        const payments = result.rows;

        if (payments.length === 0) {
            await connection.query("ROLLBACK");
            return res.json({
                ResultCode: 0,
                ResultDesc: "Callback received"
            });
        }

        const payment = payments[0];

        //process callback only once
        if (payment.status !== "pending") {
            await connection.query("COMMIT");

            return res.json({
                ResultCode: 0,
                ResultDesc: "Callback already processed"
            });
        }

        if (callback.ResultCode === 0) {
            const items = callback.CallbackMetadata?.Item || [];

            const receipt = items.find(
                item => item.Name === "MpesaReceiptNumber"
            )?.Value || null;

            await connection.query(
                `UPDATE payments
                 SET status = 'success',
                     mpesa_receipt = $1,
                     callback_data = $2
                 WHERE id = $3`,
                [receipt, JSON.stringify(req.body), payment.id]
            );

            const bookingResult = await connection.query(
                "SELECT * FROM bookings WHERE id = $1 FOR UPDATE",
                [payment.booking_id]
            );

            const bookings = bookingResult.rows;

            if (bookings.length > 0 && bookings[0].status === "pending") {

                const booking = bookings[0];

                await connection.query(
                    "UPDATE bookings SET status = 'confirmed' WHERE id = $1",
                    [booking.id]
                );

                //create one unique ticket for every ticket purchased
                for (let i = 0; i < booking.quantity; i++) {

                    const ticketCode = crypto.randomUUID();

                    await connection.query(
                        `INSERT INTO tickets
                         (booking_id, attendee_id, event_id, ticket_code)
                         VALUES ($1, $2, $3, $4)`,
                        [
                            booking.id,
                            booking.attendee_id,
                            booking.event_id,
                            ticketCode
                        ]
                    );
                }
            }
        } else {

            const bookingResult = await connection.query(
                 "SELECT * FROM bookings WHERE id = $1 FOR UPDATE",
                [payment.booking_id]
            );

            const bookings = bookingResult.rows;

            await connection.query(
                            `UPDATE payments
                             SET status = 'failed', callback_data = $1
                             WHERE id = $2`,
                            [JSON.stringify(req.body), payment.id]
                        );
            
                        if (bookings.length > 0 && bookings[0].status === "pending") {
            
                            await connection.query(
                                "UPDATE bookings SET status = 'failed' WHERE id = $1",
                                [payment.booking_id]
                            );
            
                            await connection.query(
                                "UPDATE events SET tickets_sold = tickets_sold - $1 WHERE id = $2",
                                [bookings[0].quantity, bookings[0].event_id]
                            );
                        }
                    }
            
                    await connection.query("COMMIT");
            
                    return res.json({
                        ResultCode: 0,
                        ResultDesc: "Callback processed"
                    });
            
                } catch (error) {
            
                    await connection.query("ROLLBACK");
            
                    console.error(error);
            
                    return res.status(500).json({
                        error: "Could not process payment callback"
                    });
            
                } finally {
                    connection.release();
                }
            };
            
            
            //check payment status
            export const getPaymentStatus = async (req, res) => {
                try {
                    const { booking_id } = req.params;
            
                    const result = await database.query(
                        `SELECT p.id, p.booking_id, p.amount, p.mpesa_receipt, p.status, p.created_at
                         FROM payments p
                         JOIN bookings b ON p.booking_id = b.id
                         WHERE p.booking_id = $1 AND b.attendee_id = $2`,
                        [booking_id, req.user.id]
                    );
            
                    const payments = result.rows;
            
                    if (payments.length === 0) {
                        return res.status(404).json({
                            error: "Payment not found"
                        });
                    }
            
                    return res.json(payments[0]);
            
                } catch (error) {
                    console.error(error);
            
                    return res.status(500).json({
                        error: "Could not get payment status"
                    });
                }
            };
            


               