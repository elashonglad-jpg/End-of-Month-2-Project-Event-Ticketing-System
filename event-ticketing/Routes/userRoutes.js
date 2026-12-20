import express from "express"
import { addUser, loginUser } from "../Controller/userController.js"
const route =express.Router();

//create endpoint
route.post("/add-user", addUser)//http://localhost:3001/users/add-user
route.post("/add-user", loginUser)//http://localhost:3001/users/add-user








export default route