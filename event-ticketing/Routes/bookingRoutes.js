import express from "express";
import { addBooking, getMyBookings, cancelMyBooking, removeCancelledBooking } from "../Controller/bookingController.js";
import { authenticateToken } from "../Middleware/authMiddleware.js";
const router = express.Router();
router.post("/", authenticateToken, addBooking);
router.get("/mine", authenticateToken, getMyBookings);
router.patch("/:id/cancel", authenticateToken, cancelMyBooking);
router.delete("/:id", authenticateToken, removeCancelledBooking);
export default router;
