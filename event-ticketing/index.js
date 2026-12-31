import  express from 'express'
import chalk from "chalk"
import dotenv from 'dotenv'
import pool from './Db/database.js'
import cors from "cors"
import userRoutes from "./Routes/userRoutes.js"
import ticketRoutes from "./Routes/ticketRoutes.js"
import eventRoutes from "./Routes/eventRoutes.js"
import bookingRoutes from "./Routes/bookingRoutes.js"
import paymentRoutes from "./Routes/paymentRoutes.js"
import dashboardRoutes from "./Routes/dashboardRoutes.js"

dotenv.config()


const PORT = Number(process.env.PORT) || 3002
const app = express()
app.use(cors())
app.use(express.json())

//middleware
app.use(express.json())
app.use("/users", userRoutes)
app.use("/tickets", ticketRoutes)
app.use("/events", eventRoutes)
app.use("/bookings", bookingRoutes)
app.use("/payments", paymentRoutes)
app.use("/dashboard", dashboardRoutes)

//test endpoint
/*app.get("/", (req, res) =>{
    return res.json({
        Message:"Event Ticketing System API is running"

    })
})*/

//endpoints
//health
app.get("/health", (req, res) => {
    res.json({status:"ok"})
})


const startSever = async () => {
    try {
        await pool.query("SELECT NOW()");   
        console.log(chalk.green("Postgress connected successfully"))

        /*app.listen(3001, () =>{
    console.log(chalk.green(`server is running on http://localhost:3001`))
})*/    
        app.listen(PORT, ()=> {
    console.log(chalk.green(`server is running on http://localhost:${PORT}`))   
})
    
    } catch (error) {
        console.log(chalk.red(`database connection failed with error: ${error.message}`))

        process.exit(1);    
    
    }
}

startSever()
;




//server port

/*app.listen(3001, () =>{
    console.log(chalk.green(`server is running on http://localhost:3001`))
})*/


/*const startSever = async () => {
    try {
        await pool.query("SELECT NOW()");   
        console.log(chalk.green("Postgress connected successfully"))
          
        app.listen(PORT, ()=> {
    console.log(chalk.green(`server is running on http://localhost:${PORT}`))   
})
    
    } catch (error) {
        console.log(chalk.red(`database connection failed with error: ${error.message}`))

        process.exit(1);    
    
    }
}

startSever()
;*/





