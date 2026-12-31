import express from "express";
import {
    addBooking,
    getMyBookings,
    getOneBooking,
    cancelBooking
} from "../Controller/bookingController.js";
import { verifyToken, checkRole } from "../Middleware/authMiddleware.js";

const route = express.Router();

route.post("/", verifyToken, checkRole("attendee"), addBooking);
route.get("/my-bookings", verifyToken, checkRole("attendee"), getMyBookings);
route.get("/:id", verifyToken, checkRole("attendee"), getOneBooking);
route.patch("/:id/cancel", verifyToken, checkRole("attendee"), cancelBooking);

export default route;
