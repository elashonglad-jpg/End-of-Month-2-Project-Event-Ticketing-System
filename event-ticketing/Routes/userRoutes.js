import express from "express"
import { addUser, loginUser, getAllUsers, getUserProfile, logoutUser } from "../Controller/userController.js"
import { verifyToken } from "../Middleware/authMiddleware.js";
const route =express.Router();

//create endpoint
route.post("/add-user", addUser)//http://localhost:3001/users/add-user
route.post("/login-user", loginUser)//http://localhost:3001/users/login-user
route.get("/all-users", getAllUsers)//http://localhost:3001/users/all-users
route.get("/:id",verifyToken, getUserProfile)//http://localhost:3001/users/:id
route.post("/logout", logoutUser); // http://localhost:3001/users/logout








export default route