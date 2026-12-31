import express from "express";
import {
    getMyEventsDashboard,
    getAllMyEventsDashboard
} from "../Controller/dashboardController.js";
import { verifyToken, checkRole } from "../Middleware/authMiddleware.js";

const route = express.Router();

route.get("/event/:id", verifyToken, checkRole("organiser"), getMyEventsDashboard);
route.get("/events", verifyToken, checkRole("organiser"), getAllMyEventsDashboard);

export default route;
