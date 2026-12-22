import {
  addUserServices,
  loginUserServices,
  getAllUsersServices,
  getUserProfileServices
} from "../services/userServices.js";

export const addUser = async (req, res) => {
  const { fullname, email, password, role } = req.body;

  if (![fullname, email, password, role].every((value) => typeof value === "string" && value.trim())) {
    return res.status(400).json({ error: "Full name, email, password, and role are required." });
  }

  const cleanFullname = fullname.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanRole = role.trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters." });
  }
  if (!["organiser", "attendee"].includes(cleanRole)) {
    return res.status(400).json({ error: "Role must be organiser or attendee." });
  }

  try {
    const user = await addUserServices(cleanFullname, cleanEmail, password, cleanRole);
    return res.status(201).json({ message: "User registered successfully.", user });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ error: "That email is already registered." });
    }
    console.error("Signup failed:", error.message);
    return res.status(500).json({ error: "Could not register user." });
  }
};

export const loginUser = async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  try {
    const result = await loginUserServices(email.trim().toLowerCase(), password);
    if (!result) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    return res.json({ message: "Login successful.", ...result });
  } catch (error) {
    console.error("Login failed:", error.message);
    return res.status(500).json({ error: "Could not log in." });
  }
};

export const getAllUsers = async (req, res) => {
  try {
    const users = await getAllUsersServices();
    return res.json({ users });
  } catch (error) {
    console.error("Could not get users:", error.message);
    return res.status(500).json({ error: "Could not get users." });
  }
};

export const getUserProfile = async (req, res) => {
  try {
    const user = await getUserProfileServices(req.user.id);
    if (!user) return res.status(404).json({ error: "User not found." });
    return res.json({ user });
  } catch (error) {
    console.error("Could not get profile:", error.message);
    return res.status(500).json({ error: "Could not get user profile." });
  }
};
