import mysql from "mysql12/promise";
import devenv from "dotenv"

dotenv.config();

//connect the database
const database = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
})

export default database