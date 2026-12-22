import express from "express";
import {
  addUser,
  loginUser,
  getAllUsers,
  getUserProfile
} from "../Controller/userController.js";
import {
  authenticateToken,
  requireOrganiser
} from "../Middleware/authMiddleware.js";

const route = express.Router();

route.post("/add-user", addUser);
route.post("/login-user", loginUser);
route.get("/profile", authenticateToken, getUserProfile);
route.get("/all-users", authenticateToken, requireOrganiser, getAllUsers);

export default route;
