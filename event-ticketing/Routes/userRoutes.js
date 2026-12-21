import express from "express"
import { addUser, loginUser, getAllUsers } from "../Controller/userController.js"
const route =express.Router();

//create endpoint
route.post("/add-user", addUser)//http://localhost:3001/users/add-user
route.post("/login-user", loginUser)//http://localhost:3001/users/login-user
route.get("/all-users", getAllUsers)//http://localhost:3001/users/all-users








export default route