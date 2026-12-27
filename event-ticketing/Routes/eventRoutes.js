import express from "express";
import { getAllEvents, createEventController, updateEventController, deleteEventController } from "../Controller/eventController.js";
import { authenticateToken, requireOrganiser } from "../Middleware/authMiddleware.js";
const router = express.Router();
router.get("/", getAllEvents);
router.post("/", authenticateToken, requireOrganiser, createEventController);
router.put("/:id", authenticateToken, requireOrganiser, updateEventController);
router.delete("/:id", authenticateToken, requireOrganiser, deleteEventController);
export default router;
