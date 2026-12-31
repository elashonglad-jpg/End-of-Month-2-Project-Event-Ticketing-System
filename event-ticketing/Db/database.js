//file that will create our connection pool
import pg from "pg"
import dotenv from "dotenv"
import chalk from "chalk"

dotenv.config();

//declare & initialize our connection pool 
const { Pool } = pg

//connect the database
const pool = new Pool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: Number(process.env.DB_PORT) || 5432
})

//succesfull connection
pool.on("connect", () => {
    console.log(chalk.green("Connection Successfull!!"))
    })

    //if  error
pool.on("error", () =>{
    console.log(chalk.red("Connection failed error"))
})

export default pool