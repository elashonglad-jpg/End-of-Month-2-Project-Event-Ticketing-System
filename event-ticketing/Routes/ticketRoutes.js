import express from "express";
import { getMyTickets, getMyTicketsLegacy, checkIn } from "../Controller/ticketsController.js";
import { authenticateToken, requireOrganiser } from "../Middleware/authMiddleware.js";

const router = express.Router();
router.get("/mine", authenticateToken, getMyTickets);
router.post("/check-in", authenticateToken, requireOrganiser, checkIn);
// Keep the URLs used by the other ticket controller working too.
router.get("/my-tickets", authenticateToken, getMyTicketsLegacy);
router.post("/verify", authenticateToken, requireOrganiser, checkIn);
export default router;
