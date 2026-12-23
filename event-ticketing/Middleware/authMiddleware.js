import jwt from "jsonwebtoken";
import pool from "../Db/database.js"

//check whether user is logged in
export const verifyToken = async (req, res, next) => {
    const token = req.headers.authorization?.split(" ")[1];

    if (!token) {
        return res.status(401).json({
            error: "Access denied. Please log in."
        })
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        // console.log(decoded)

        const result = await pool.query(
            "SELECT id, fullname, email, role, is_active FROM users WHERE id = $1",
            [decoded.id]
        );
        console.log(result.rows)
        if (result.rows.length === 0 || !result.rows[0].is_active) {
            return res.status(401).json({ error: "User not found or account inactive" });
        }
        req.user = result.rows[0];
        // const users = result.rows;
        next();

    } catch (error) {
        console.log(error)
        return res.status(401).json({
            error: "Invalid or expired token"
        })
    }
};
//check user role
export const checkRole = (...roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ error: "You are not allowed to perform this action" })
        }
        next();
    };
};

