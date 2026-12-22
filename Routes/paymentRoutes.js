import express from "express";
import { processPayment, mpesaCallback } from "../Controller/paymentController.js";
import { authenticateToken } from "../Middleware/authMiddleware.js";
const router = express.Router();
router.post("/start", authenticateToken, processPayment);
// Only connect this to a real, verified Daraja callback when payment setup is added.
router.post("/mpesa-callback", mpesaCallback);
export default router;
