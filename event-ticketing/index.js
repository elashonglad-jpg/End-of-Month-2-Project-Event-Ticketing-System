import express from "express";
import { fileURLToPath as publicPath } from "node:url";
import cors from "cors";
import chalk from "chalk";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import pool from "./Db/database.js";
import userRoutes from "./Routes/userRoutes.js";
import eventRoutes from "./Routes/eventRoutes.js";
import bookingRoutes from "./Routes/bookingRoutes.js";
import paymentRoutes from "./Routes/paymentRoutes.js";
import ticketRoutes from "./Routes/ticketRoutes.js";
import dashboardRoutes from "./Routes/dashboardRoutes.js";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });
const app = express();
const PORT = Number(process.env.PORT) || 3001;
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.static(publicPath(new URL("./public", import.meta.url))));
app.use("/users", userRoutes);
app.use("/events", eventRoutes);
app.use("/bookings", bookingRoutes);
app.use("/payments", paymentRoutes);
app.use("/tickets", ticketRoutes);
app.use("/dashboard", dashboardRoutes);
app.get("/health", (req, res) => res.json({ status: "ok" }));

async function startServer() {
  try {
    await pool.query("SELECT 1");
    console.log(chalk.green("PostgreSQL connected successfully"));
    app.listen(PORT, () => console.log(chalk.green(`Server is running at http://localhost:${PORT}`)));
  } catch (error) {
    console.error(chalk.red(`Database connection failed: ${error.message}`));
    process.exitCode = 1;
    await pool.end();
  }
}
startServer();

