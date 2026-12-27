import pool from "../Db/database.js";

// The database calls these columns name and password_hash.
export const addUserModel = async (fullname, email, passwordHash, role) => {
  const result = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, is_active)
     VALUES ($1, $2, $3, $4, TRUE)
     RETURNING id, name AS fullname, email, role, is_active`,
    [fullname, email, passwordHash, role]
  );
  return result.rows[0];
};

export const loginUserModel = async (email) => {
  const result = await pool.query(
    `SELECT id, name AS fullname, email, password_hash AS password, role, is_active
     FROM users WHERE email = $1`, [email]
  );
  return result.rows[0];
};

export const getAllUsersModel = async () => {
  const result = await pool.query(
    `SELECT id, name AS fullname, email, role, is_active FROM users ORDER BY id`
  );
  return result.rows;
};

export const getUserProfileModel = async (id) => {
  const result = await pool.query(
    `SELECT id, name AS fullname, email, role, is_active FROM users WHERE id = $1`, [id]
  );
  return result.rows[0];
};
