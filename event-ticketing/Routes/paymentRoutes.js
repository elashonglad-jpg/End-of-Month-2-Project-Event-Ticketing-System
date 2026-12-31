import express from "express";
import {
    initiatePayment,
    mpesaCallback,
    getPaymentStatus
} from "../Controller/paymentController.js";
import { verifyToken, checkRole } from "../Middleware/authMiddleware.js";

const route = express.Router();

route.post("/initiate", verifyToken, checkRole("attendee"), initiatePayment);
route.post("/mpesa/callback", mpesaCallback);
route.get("/status/:booking_id", verifyToken, checkRole("attendee"), getPaymentStatus);

export default route;
