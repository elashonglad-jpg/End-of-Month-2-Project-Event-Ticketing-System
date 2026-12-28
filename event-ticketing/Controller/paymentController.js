import { error } from "console";
import database from "../Db/database.js";
import crypto from "crypto";

//get access from token from safaricom
const getMpesaToken = async () => {
    const baseUrl = process.env.MPESA_ENV === "production"
        ? "https://api.safaricom.co.ke"
        : "https://sandbox.safaricom.co.ke";

    const credentials = Buffer.from(
        `${process.env.MPESA_CONSUMER_KEY}:${process.env.MPESA_CONSUMER_SECRET}`
    ).toString("base64");

    const response = await fetch(`${baseUrl}/oath/v1/generate?grant_type=client_credentials`, {
        headers: { Authorization: `Basic ${credentials}` }
    })
    const data = await response.json();
    if (!response.ok || !data.access_token) {
        throw new Error("Could not get M-pesa access token");
    }
    return { token: data.access_token, baseUrl }
};

//start M-pesa payment
export const initiatePayment = async (req, res) => {
    try {
        const { booking_id, phone } = req.body
        if (!booking_id || !phone) {
            return res.status(400).json({
                error: "Booking Id and phone number are required"
            })
        }
        const result = await database.query(
            `SELECT b.*, p.id AS payment_id
            FROM bookings b
            LEFT JOIN payments p ON p.booking_id = b.id
            WHERE b.id = $1 AND b.attendee_id = $2`,
            [booking_id, req.user.id]
        );
        const bookings = result.rows;
        if (booking_id.length === 0) {
            return res.status(404).json({ error: "Booking not found" });
        }
        const booking = booking[0];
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
            })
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
                error: "Enter a valid kenyan phone number"
            })
        }

        const payload = {
            BusiessShortCode: process.env.MPESA_SHORTCODE,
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

        const data = await response.json();

        if (!response.ok || data.ResponseCode !== "0") {
            return res.status(502).json({
                error: "M-Pesa payment request failed",
                details: data.errorMessage || data.ResponseDescription
            });
        }

        await database.query(
            `INSERT INTO payments
                     (booking_id, phone, amount, checkout_request_id, merchant_request_id, status)
                     VALUES ($1, $2, $3, $4, $5, 'pending')`,
            [
                booking.id,
                formattedPhone,
                amount,
                data.CheckoutRequestID,
                data.MerchantRequestID
            ]
        );

        return res.status(200).json({
            Message: "Payment request sent. Check your phone and enter your M-Pesa PIN.",
            checkoutRequestId: data.CheckoutRequestID
        });

    } catch (error) {
        console.error(error);

        return res.status(500).json({
            error: "Could not initiate payment"
        });
    }
};
