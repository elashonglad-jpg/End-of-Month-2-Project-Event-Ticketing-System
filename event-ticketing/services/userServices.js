import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import {
  addUserModel,
  loginUserModel,
  getAllUsersModel,
  getUserProfileModel
} from "../models/userModel.js";

export const addUserServices = async (fullname, email, password, role) => {
  const passwordHash = await bcrypt.hash(password, 12);
  return addUserModel(fullname, email, passwordHash, role);
};

export const loginUserServices = async (email, password) => {
  const user = await loginUserModel(email);
  if (!user || !user.is_active) return null;

  const passwordMatches = await bcrypt.compare(password, user.password);
  if (!passwordMatches) return null;

  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is missing from the environment settings");
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );

  return {
    token,
    user: {
      id: user.id,
      fullname: user.fullname,
      email: user.email,
      role: user.role
    }
  };
};

export const getAllUsersServices = () => getAllUsersModel();

export const getUserProfileServices = (id) => getUserProfileModel(id);
