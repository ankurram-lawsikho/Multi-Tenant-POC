import { Router } from "express";
import { AppDataSource } from "../config/data-source.js";
import { User } from "../entities/User.js";
import { Organization } from "../entities/Organization.js";
import { Team } from "../entities/Team.js";
import { Permission } from "../entities/Permission.js";
import { signToken } from "../utils/jwt.js";
import { authMiddleware, getUserMiddleware } from "../middleware/auth.js";
import bcrypt from "bcrypt";

const router = Router();

// Register user
router.post("/register", async (req, res) => {
  try {
    const { email, password, firstName, lastName } = req.body;

    if (!email || !password || !firstName || !lastName) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const userRepo = AppDataSource.getRepository(User);
    
    // Check if user already exists
    const existingUser = await userRepo.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ message: "User already exists" });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const user = userRepo.create({
      email,
      password: hashedPassword,
      firstName,
      lastName
    });

    await userRepo.save(user);

    res.status(201).json({ message: "User created successfully", userId: user.id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// Login user
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ 
      where: { email },
      relations: ["permissions", "permissions.team", "permissions.team.organization"]
    });

    if (!user) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // Generate token
    const token = signToken(user);

    res.json({ 
      message: "Login successful", 
      token,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        permissions: user.permissions.map(p => ({
          organization: p.team.organization.name,
          team: p.team.name,
          role: p.role
        }))
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// Get user profile (using auth middleware)
router.get("/profile", authMiddleware, getUserMiddleware, async (req, res) => {
  try {
    res.json({
      user: {
        id: req.user.id,
        email: req.user.email,
        firstName: req.user.firstName,
        lastName: req.user.lastName,
        permissions: req.user.permissions.map(p => ({
          organization: p.team.organization.name,
          team: p.team.name,
          role: p.role
        }))
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
});

export default router;
