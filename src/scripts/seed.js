import { AppDataSource } from "../config/data-source.js";
import { User } from "../entities/User.js";
import { Organization } from "../entities/Organization.js";
import { Team } from "../entities/Team.js";
import { Permission } from "../entities/Permission.js";
import bcrypt from "bcrypt";

async function seed() {
  try {
    await AppDataSource.initialize();
    console.log("Database connected for seeding");

    // Clear existing data
    //await AppDataSource.getRepository(Permission).clear();
    //await AppDataSource.getRepository(Team).clear();
    //await AppDataSource.getRepository(Organization).clear();
    //await AppDataSource.getRepository(User).clear();

    // Create a test user (no roles initially)
    const userRepo = AppDataSource.getRepository(User);
    const hashedPassword = await bcrypt.hash("password123", 10);

    const testUser = userRepo.create({
      email: "test@example.com",
      password: hashedPassword,
      firstName: "Test",
      lastName: "User"
    });

    await userRepo.save(testUser);

    console.log("Seed data created successfully!");
    console.log("\nTest User:");
    console.log("Email: test@example.com, Password: password123");
    console.log("This user has no roles initially. After login, they can create an organization and become Admin.");

    await AppDataSource.destroy();
  } catch (error) {
    console.error("Seeding error:", error);
    process.exit(1);
  }
}

seed();
