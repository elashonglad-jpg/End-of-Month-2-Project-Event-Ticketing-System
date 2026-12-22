import pool from "../Db/database.js";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";


//add new user
export const addUser = async (req, res) => {
    try {
        const { fullname, email, password, role } = req.body;
        //field validation
        if (!fullname || !email || !password || !role) {
            return res.status(400).json({ error: "All fields are required" });
        }
        /* if(!["organiser", "attendee"].includes(role)) {
             return res.status(400).json({error:"Role must be organiseror attendee"});
         }
         if(password.length < 8) {
             return res.status(400).json({error:"Passwword must be atleast 8 characters"})
         }*/
        //console.log(password)
        //harshing the password
        const hashedPassword = await bcrypt.hash(password, 12);
        //console.log(hashedPassword)
        const result = await pool.query(`INSERT INTO users (fullname, email, password, role) VALUES ($1, $2, $3, $4)
                RETURNING * `, [fullname, email, hashedPassword, role])

        return res.status(201).json({
            "Message": "User registered successfully",
            "userId": result.rows[0]
        })

    } catch (error) {
        console.error(error)
        return res.status(500).json({ error: "Could not register user" });

    }

};

//login user
export const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: "Email and password required" });
        }
        const { rows: users } = await pool.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({ error: "Invalid email or password" });
        }

        const user = users[0];
        const passwordMatch = await bcrypt.compare(password, user.password);

        console.log({
            foundEmail: user.email,
            passwordMatch,
            isActive: user.is_active,
        })

        if (!passwordMatch || !user.is_active) {
            return res.status(401).json({ error: "Invalid email or password" })
        }
        const token = jwt.sign(
            { id: user.id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
        );
        return res.json({
            message: "Login successful",
            token,
            user: {
                id: user.id,
                fullname: user.fullname,
                email: user.email,
                role: user.role
            }
        })

    } catch (error) {
        console.error(error)
        return res.status(500).json({ error: "Could not log in" })
    }
};

//get all users
export const getAllUsers = async (req, res) => {
    try {
        const users = await pool.query(
            "SELECT id, fullname, email, password, role, is_active, created_at FROM users")
        return res.json(users);
    } catch (error) {
        console.error(error)
        return res.status(500).json({ error: "Could not get users" })

    }

}

//get user profile
export const getUserProfile = async (req, res) => {
    try {
        const userId = Number(req.params.id);
        // Check user permissions
        if (req.user.role !== "organiser" && req.user.id !== userId) {
            return res.status(403).json({ error: "You can only view your profile" });
        }
        // Get user from PostgreSQL database
        const result = await pool.query(
            `SELECT id, fullname, email, role, is_active, created_at
              FROM users
              WHERE id = $1`,
            [userId]
        );
        // Check if user exists
        if (result.rows.length === 0) {
            return res.status(404).json({ error: "User not found" })
        }
        return res.json(result.rows[0])

    } catch (error) {
        console.error("Error getting user profile:", error);
        return res.status(500).json({ error: "Could not get user profile" });

    }
}

//logout users
export const logoutUser = (req, res) => {
    console.log(error)
    return res.json({
        Message: "Logout successful.Remove the token from the client."
    })
};