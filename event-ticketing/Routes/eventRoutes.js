import express from "express";
import {
    getAllEvents,
    getOneEvent,
    searchEvents,
    addEvent,
    updateEvent,
    deleteEvent
} from "../Controller/eventController.js";
import { verifyToken, checkRole } from "../Middleware/authMiddleware.js";

const route = express.Router();

route.get("/", getAllEvents);
route.get("/search", searchEvents);
route.get("/:id", getOneEvent);
route.post("/", verifyToken, checkRole("organiser"), addEvent);
route.put("/:id", verifyToken, checkRole("organiser"), updateEvent);
route.delete("/:id", verifyToken, checkRole("organiser"), deleteEvent);

export default route;
