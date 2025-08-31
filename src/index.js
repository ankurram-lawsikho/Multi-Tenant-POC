import "reflect-metadata";
import express from "express";
import dotenv from "dotenv";
import { AppDataSource } from "./config/data-source.js";
import courseRoutes from "./routes/courseRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import orgRoutes from "./routes/orgRoutes.js";
import logRoutes from "./routes/logRoutes.js";
import { routeLoggerMiddleware } from "./middleware/logger.js";
import swaggerUi from 'swagger-ui-express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();
const app = express();
app.use(express.json());

// Add logger middleware before routes
app.use(routeLoggerMiddleware);

// Swagger documentation
const swaggerDocument = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'swagger.json'), 'utf8')
);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.use("/api/auth", authRoutes);
app.use("/api/org", orgRoutes);
app.use("/api/logs", logRoutes);
app.use("/api/courses", courseRoutes);

AppDataSource.initialize()
  .then(() => {
    console.log("DB connected");
    app.listen(3000, () => {
      console.log("Server running on http://localhost:3000");
      console.log("API Documentation available at http://localhost:3000/api-docs");
    });
  })
  .catch((err) => console.error("DB error:", err));
