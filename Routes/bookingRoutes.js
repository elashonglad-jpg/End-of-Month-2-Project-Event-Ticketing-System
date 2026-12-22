import express from "express";
import { addBooking, getMyBookings } from "../Controller/bookingController.js";
import { authenticateToken } from "../Middleware/authMiddleware.js";
const router = express.Router();
router.post("/", authenticateToken, addBooking);
router.get("/mine", authenticateToken, getMyBookings);
export default router;
