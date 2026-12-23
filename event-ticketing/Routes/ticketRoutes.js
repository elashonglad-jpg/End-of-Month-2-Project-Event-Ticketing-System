//import express router
import express from "express";
//import ticket controller handlers
import { getMyTickets, verifyTicket } from "../Controller/ticketController.js";
//import auth and role middleware
import { verifyToken, checkRole } from "../Middleware/authMiddleware.js";

//create ticket router
const route = express.Router();

//get tickets belonging to logged-in attendee
route.get("/my-tickets", verifyToken, checkRole("attendee"), getMyTickets); //http://localhost:3001/tickets/my-tickets

//verify ticket code for an event organiser
route.post("/verify", verifyToken, checkRole("organiser"), verifyTicket); //http://localhost:3001/tickets/verify

//export ticket router
export default route;
