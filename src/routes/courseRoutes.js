// src/routes/courseRoutes.js
import { Router } from "express";
import { AppDataSource } from "../config/data-source.js";
import { Course } from "../entities/Course.js";
import { checkRole } from "../middleware/checkRole.js";
import { authMiddleware, getUserMiddleware } from "../middleware/auth.js";

const router = Router();

// Get all courses for a team (Viewer+ role in the team)
router.get("/teams/:teamName/courses", 
  checkRole(":teamName", "Viewer"), 
  async (req, res) => {
    try {
      const { teamName } = req.params;
      const { status, difficulty, limit = 50 } = req.query;

      const team = req.targetEntity; // Available from checkRole middleware

      // Build query for courses
      const courseRepo = AppDataSource.getRepository(Course);
      let query = courseRepo.createQueryBuilder("course")
        .where("course.teamId = :teamId", { teamId: team.id })
        .orderBy("course.createdAt", "DESC");

      // Apply filters
      if (status) {
        query = query.andWhere("course.status = :status", { status });
      }
      if (difficulty) {
        query = query.andWhere("course.difficulty = :difficulty", { difficulty });
      }

      const courses = await query
        .limit(parseInt(limit))
        .getMany();

      res.json({
        courses,
        team: {
          id: team.id,
          name: team.name,
          organization: team.organization.name
        },
        filters: {
          status,
          difficulty,
          limit: parseInt(limit)
        }
      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Get a specific course (Viewer+ role in the team)
router.get("/teams/:teamName/courses/:courseId", 
  checkRole(":teamName", "Viewer"), 
  async (req, res) => {
    try {
      const { courseId } = req.params;
      const team = req.targetEntity; // Available from checkRole middleware

      // Find the course
      const courseRepo = AppDataSource.getRepository(Course);
      const course = await courseRepo.findOne({
        where: { 
          id: parseInt(courseId),
          team: { id: team.id }
        },
        relations: ["team"]
      });

      if (!course) {
        return res.status(404).json({ 
          message: "Course not found in this team" 
        });
      }

      res.json({
        course,
        team: {
          id: team.id,
          name: team.name,
          organization: team.organization.name
        }
      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Create a new course (Manager+ role in the team)
router.post("/teams/:teamName/courses", 
  checkRole(":teamName", "Manager"), 
  async (req, res) => {
    try {
      const { title, description, content, duration, difficulty, status } = req.body;
      const team = req.targetEntity; // Available from checkRole middleware

      if (!title) {
        return res.status(400).json({ message: "Course title is required" });
      }

      // Create the course
      const courseRepo = AppDataSource.getRepository(Course);
      const course = courseRepo.create({
        title,
        description,
        content,
        duration: duration ? parseInt(duration) : null,
        difficulty: difficulty || "Beginner",
        status: status || "Draft",
        team: team
      });

      await courseRepo.save(course);

      res.status(201).json({
        message: "Course created successfully",
        course: {
          id: course.id,
          title: course.title,
          description: course.description,
          difficulty: course.difficulty,
          status: course.status,
          team: {
            id: team.id,
            name: team.name,
            organization: team.organization.name
          }
        }
      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Update a course (Manager+ role in the team)
router.put("/teams/:teamName/courses/:courseId", 
  checkRole(":teamName", "Manager"), 
  async (req, res) => {
    try {
      const { courseId } = req.params;
      const { title, description, content, duration, difficulty, status } = req.body;
      const team = req.targetEntity; // Available from checkRole middleware

      // Find the course
      const courseRepo = AppDataSource.getRepository(Course);
      const course = await courseRepo.findOne({
        where: { 
          id: parseInt(courseId),
          team: { id: team.id }
        },
        relations: ["team"]
      });

      if (!course) {
        return res.status(404).json({ 
          message: "Course not found in this team" 
        });
      }

      // Update the course
      if (title) course.title = title;
      if (description !== undefined) course.description = description;
      if (content !== undefined) course.content = content;
      if (duration !== undefined) course.duration = duration ? parseInt(duration) : null;
      if (difficulty) course.difficulty = difficulty;
      if (status) course.status = status;

      await courseRepo.save(course);

      res.json({
        message: "Course updated successfully",
        course: {
          id: course.id,
          title: course.title,
          description: course.description,
          difficulty: course.difficulty,
          status: course.status,
          team: {
            id: team.id,
            name: team.name,
            organization: team.organization.name
          }
        }
      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Delete a course (Admin role in the team)
router.delete("/teams/:teamName/courses/:courseId", 
  checkRole(":teamName", "Admin"), 
  async (req, res) => {
    try {
      const { courseId } = req.params;
      const team = req.targetEntity; // Available from checkRole middleware

      // Find the course
      const courseRepo = AppDataSource.getRepository(Course);
      const course = await courseRepo.findOne({
        where: { 
          id: parseInt(courseId),
          team: { id: team.id }
        },
        relations: ["team"]
      });

      if (!course) {
        return res.status(404).json({ 
          message: "Course not found in this team" 
        });
      }

      // Delete the course
      await courseRepo.remove(course);

      res.json({
        message: "Course deleted successfully",
        courseId: parseInt(courseId),
        team: {
          id: team.id,
          name: team.name,
          organization: team.organization.name
        }
      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Get all courses for the authenticated user across all their teams
router.get("/my-courses", 
  authMiddleware, 
  getUserMiddleware, 
  async (req, res) => {
    try {
      const { status, difficulty, limit = 100 } = req.query;

      // Get all teams the user has access to
      const userTeams = req.user.permissions.map(p => p.team.id);

      if (userTeams.length === 0) {
        return res.json({
          courses: [],
          message: "No teams found for user"
        });
      }

      // Build query for courses
      const courseRepo = AppDataSource.getRepository(Course);
      let query = courseRepo.createQueryBuilder("course")
        .leftJoinAndSelect("course.team", "team")
        .leftJoinAndSelect("team.organization", "organization")
        .where("course.teamId IN (:...teamIds)", { teamIds: userTeams })
        .orderBy("course.createdAt", "DESC");

      // Apply filters
      if (status) {
        query = query.andWhere("course.status = :status", { status });
      }
      if (difficulty) {
        query = query.andWhere("course.difficulty = :difficulty", { difficulty });
      }

      const courses = await query
        .limit(parseInt(limit))
        .getMany();

      res.json({
        courses,
        userTeams: userTeams.length,
        filters: {
          status,
          difficulty,
          limit: parseInt(limit)
        }
      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

export default router;
