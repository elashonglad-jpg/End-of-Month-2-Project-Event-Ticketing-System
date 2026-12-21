//import { useId, useImperativeHandle } from "react";
/*import pool from "../Db/database.js";


// add new user
export const addUserModel = async (fullname, email, password, role, is_active) => {
    const result = await pool.query(
        `INSERT INTO users (fullname, email, password, role, is_active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [fullname, email, password, role, is_active]
    );
    return result.rows[0].id;
};

// login Users
export const loginUserModel = async (req, res) => {
     const { rows: users } = await pool.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );
};


// get all users
export const getAllUsersModel = async () => {
    const result = await pool.query(
        "SELECT id, fullname, email, password, role, is_active, created_at FROM users"
    );
    return result.rows;
};

// get userProfile
export const getUserProfileModel = async (id) => {
    const result = await pool.query(
        `SELECT id, fullname, email, role, is_active, created_at
         FROM users
         WHERE id = $1`,
        [userId]
    );
    return result.rows[0];
};

*/