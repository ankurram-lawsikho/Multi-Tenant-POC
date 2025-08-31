import { DataSource } from "typeorm";
import { User } from "../entities/User.js";
import { Organization } from "../entities/Organization.js";
import { Team } from "../entities/Team.js";
import { Permission } from "../entities/Permission.js";
import { Course } from "../entities/Course.js";

export const AppDataSource = new DataSource({
  type: "postgres",
  host: process.env.DB_HOST || "localhost",
  port: 5432,
  username: process.env.DB_USER || "postgres",
  password: process.env.DB_PASS || "postgres",
  database: process.env.DB_NAME || "rbac_poc",
  synchronize: true, // only for dev
  logging: false,
  entities: [User, Organization, Team, Permission, Course],
});
