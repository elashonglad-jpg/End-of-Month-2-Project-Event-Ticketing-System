import jwt from "jsonwebtoken";

export const authenticateToken = (req, res, next) => {
  const authorization = req.get("authorization");
  if (!authorization || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({ error: "A bearer token is required." });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ error: "Token authentication is not configured." });
  }

  try {
    req.user = jwt.verify(authorization.slice(7), process.env.JWT_SECRET);
    return next();
  } catch {
    return res.status(401).json({ error: "The token is invalid or expired." });
  }
};

export const requireOrganiser = (req, res, next) => {
  if (req.user?.role !== "organiser") {
    return res.status(403).json({ error: "Organiser access is required." });
  }
  return next();
};
