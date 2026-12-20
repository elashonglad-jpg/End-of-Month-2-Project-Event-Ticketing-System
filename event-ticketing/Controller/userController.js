import pool from "../Db/database.js";


//add new user
export const addUser =async (req, res) => {
    try {
        const { fullname, email, password, role } = req.body;
        if(!fullname || !email || !password || !role ) {
            return res.status(400).json({error:"All fields are required"});
        }
       /* if(!["organiser", "attendee"].includes(role)) {
            return res.status(400).json({error:"Role must be organiseror attendee"});
        }
        if(password.length < 8) {
            return res.status(400).json({error:"Passwword must be atleast 8 characters"})
        }*/

            const result = await pool.query(`INSERT INTO users (fullname, email, password, role) VALUES ($1, $2, $3, $4)
                RETURNING * `,[fullname, email, password, role])

                return res.status(201).json({
                    "Message": "User registered successfully",
                    "userId": result.rows[0]
                })
        
    } catch (error) {
        //console.error(error)
        return res.status(500).json({ error: "Could not register user" });
        
    }

};



//login user
export const loginUser = async (req, res) => {
    try {
        const {email, password} = req.body;

        if (!email || !password){
            return res.status(400).json({error: "Email and password required"});
        }
        const { rows: users } = await database.query(
            "SELECT * FROM users WHERE email = $1",
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({error: "Invalid email or password"});
        }

        const user = users[0];
        const passwordMatch = await compare(password, user.password);

        if(!passwordMatch || !user.is_active) {
            return res.status(401).json({error: "Invalid email or password"})
        }
        const token = jwt.sign(
            {id: user.id, role: user.role },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN || "1d"}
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
            return res.status(500).json({error: "Could not log in"})   
    }
};

//get all users
export const getAllUsers = async (req, res) => {
    try {
        const[users] = await database.query(
            "SELECT id, fullname, email, role, is activ, created_at FROM users"
        );
        return res.json(users);
    } catch (error) {
        return res.status(500).json({ error:"Could not get users"})
        
    }

}