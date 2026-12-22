import express from "express";
import { getDashboardStats } from "../Controller/dashboardController.js";
import { authenticateToken, requireOrganiser } from "../Middleware/authMiddleware.js";
const router = express.Router();
router.get("/:eventId", authenticateToken, requireOrganiser, getDashboardStats);
export default router;
