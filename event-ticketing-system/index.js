import  express from 'express'
import dotenv from 'dotenv'

dotenv.config()

const app = express()

//middleware
app.use(express.json())

//test endpoint
app.get("/", (req, res) =>{
    return res.json({
        Message:"Event Ticketing System API is running"

    })
})

//endpoints
//health
app.get("/health", (req, res) =>{
    res.json({status:"ok"})
})


//server port
const startSever = async () => {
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
;





