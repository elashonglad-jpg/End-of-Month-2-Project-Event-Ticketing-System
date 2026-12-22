import { addUserModel, loginUserModel, getAllUsersModel, getUserProfileModel } from "../models/userModel.js";




//add new user
export const addUserServices = async () => {
    const addUser = await addUserModel();

    if(users.length === 0){
        return[];
    }
    return users
}

//login user
export const loginUserServices = async() =>{
    const loginUser = await loginUserModel();
    
}