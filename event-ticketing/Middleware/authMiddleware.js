import jwt from "jsonwebtoken";
import pool from "../Db/database.js"

//check whether user is logged in
export const verifyToken = async (req, res, next) =>{
    const token = req.headers.authorizaton?.split(" ")[1];

    if (!token){
        return res.status(401).json({
            error: "Access denied. Please log in."
        })
    }
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const result = await database.query(
            "SELECT id, fullname, email, role, is_active FROM users WHERE id = $1"
            [decoded.id]
        );
        if (users.lenth === 0 || !users[0].is_active){
            return res.status(401).json({error: "User not found or account inactive"});
        }
        req.users[0];
       // const users = result.rows;
       next();
   
    } catch (error) {
        console.log(error)
        return res.status(401).json({
            error: "Invalid or expired token" })
    }
};
//check user role
export const checkRole = (...roles) => {
    return (req, res, next) => {
        if(!req.user || !roles.includes(req.user.role)) {
            returnres.status(403).json({error: "You are not allowed to perform this action"})
        }
        next();
    };
};


authMiddleware.js