import express from "express";
import { getMyTickets, checkIn } from "../Controller/ticketsController.js";
import { authenticateToken, requireOrganiser } from "../Middleware/authMiddleware.js";
const router = express.Router();
router.get("/mine", authenticateToken, getMyTickets);
router.post("/check-in", authenticateToken, requireOrganiser, checkIn);
export default router;
