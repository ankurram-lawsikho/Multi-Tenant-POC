import { verifyToken } from "../utils/jwt.js";
import { AppDataSource } from "../config/data-source.js";
import { User } from "../entities/User.js";

export function authMiddleware(req, res, next) {
  const token = req.headers["authorization"]?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "No token" });

  try {
    const decoded = verifyToken(token);
    req.userId = decoded.id;
    next();
  } catch (e) {
    res.status(401).json({ error: "Invalid token" });
  }
}

// Middleware to get user with permissions
export async function getUserMiddleware(req, res, next) {
  try {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({
      where: { id: req.userId },
      relations: ["permissions", "permissions.team", "permissions.team.organization"]
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
}
