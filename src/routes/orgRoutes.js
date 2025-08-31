import { Router } from "express";
import { AppDataSource } from "../config/data-source.js";
import { User } from "../entities/User.js";
import { Organization } from "../entities/Organization.js";
import { Team } from "../entities/Team.js";
import { Permission } from "../entities/Permission.js";
import { checkRole } from "../middleware/checkRole.js";
import { authMiddleware, getUserMiddleware } from "../middleware/auth.js";

const router = Router();

// Create organization (any authenticated user can create, becomes Admin)
router.post("/organizations", authMiddleware, getUserMiddleware, async (req, res) => {
  try {
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Organization name is required" });
    }

    const orgRepo = AppDataSource.getRepository(Organization);
    const teamRepo = AppDataSource.getRepository(Team);
    const permissionRepo = AppDataSource.getRepository(Permission);
    
    // Check if organization already exists
    const existingOrg = await orgRepo.findOne({ where: { name } });
    if (existingOrg) {
      return res.status(400).json({ message: "Organization already exists" });
    }

    // Create organization
    const organization = orgRepo.create({ name });
    await orgRepo.save(organization);

    // Create default team for the organization
    const defaultTeam = teamRepo.create({ 
      name: "Default Team", 
      organization: organization 
    });
    await teamRepo.save(defaultTeam);

    // Make the user Admin of the organization
    const adminPermission = permissionRepo.create({
      user: req.user,
      team: defaultTeam,
      role: "Admin"
    });
    await permissionRepo.save(adminPermission);

    res.status(201).json({ 
      message: "Organization created successfully", 
      organization: { 
        id: organization.id, 
        name: organization.name,
        team: { id: defaultTeam.id, name: defaultTeam.name }
      },
      userRole: "Admin"
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// Get all organizations (any authenticated user)
router.get("/organizations", authMiddleware, getUserMiddleware, async (req, res) => {
  try {
    const orgRepo = AppDataSource.getRepository(Organization);
    
    const organizations = await orgRepo.find({
      relations: ["teams"]
    });

    res.json({ organizations });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// Get organization details (Admin/Manager/Viewer of that org)
router.get("/organizations/:orgName", 
  checkRole(":orgName", "Viewer"), 
  async (req, res) => {
    try {
      const organization = req.targetEntity; // req.targetEntity IS the organization
      
      res.json({ 
        organization,
        userRole: req.user.permissions.find(p => 
          p.team.organization.id === organization.id
        )?.role || "No role"
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Get teams by organization (Admin/Manager/Viewer of that org)
router.get("/organizations/:orgName/teams", 
  checkRole(":orgName", "Viewer"), 
  async (req, res) => {
    try {
      const { orgName } = req.params;

      const teamRepo = AppDataSource.getRepository(Team);
      const teams = await teamRepo.find({
        where: { organization: { name: orgName } },
        relations: ["organization"]
      });

      res.json({ 
        teams,
        organization: orgName
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Create team in specific organization (Admin only)
router.post("/organizations/:orgName/teams", 
  checkRole(":orgName", "Admin"), 
  async (req, res) => {
    try {
      const { name } = req.body;
      const organization = req.targetEntity; // req.targetEntity IS the organization

      if (!name) {
        return res.status(400).json({ message: "Team name is required" });
      }

      const teamRepo = AppDataSource.getRepository(Team);

      // Check if team already exists in the organization
      const existingTeam = await teamRepo.findOne({ 
        where: { name, organization: { id: organization.id } }
      });
      if (existingTeam) {
        return res.status(400).json({ message: "Team already exists in this organization" });
      }

      const team = teamRepo.create({ name, organization });
      await teamRepo.save(team);

      res.status(201).json({ 
        message: "Team created successfully", 
        team: { id: team.id, name: team.name, organization: organization.name }
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Assign permission to user in specific organization (Admin only) - UPDATED to use teamId
router.post("/organizations/:orgName/permissions", 
  checkRole(":orgName", "Admin"), 
  async (req, res) => {
    try {
      const { userId, teamId, role } = req.body; // Changed from teamName to teamId

      if (!userId || !teamId || !role) {
        return res.status(400).json({ message: "User ID, team ID, and role are required" });
      }

      if (!["Viewer", "Manager", "Admin"].includes(role)) {
        return res.status(400).json({ message: "Role must be Viewer, Manager, or Admin" });
      }

      const userRepo = AppDataSource.getRepository(User);
      const teamRepo = AppDataSource.getRepository(Team);
      const permissionRepo = AppDataSource.getRepository(Permission);

      // Check if target user exists
      const targetUser = await userRepo.findOne({ where: { id: userId } });
      if (!targetUser) {
        return res.status(404).json({ message: "User not found" });
      }

      const organization = req.targetEntity; // req.targetEntity IS the organization

      // Check if team exists in the organization using teamId
      const team = await teamRepo.findOne({ 
        where: { id: teamId, organization: { id: organization.id } },
        relations: ["organization"]
      });
      if (!team) {
        return res.status(404).json({ message: "Team not found in this organization" });
      }

      // Check if permission already exists
      const existingPermission = await permissionRepo.findOne({
        where: { user: { id: userId }, team: { id: teamId } }
      });

      if (existingPermission) {
        // Update existing permission
        existingPermission.role = role;
        await permissionRepo.save(existingPermission);
        res.json({ 
          message: "Permission updated successfully",
          permission: { userId, teamId, role, organization: organization.name, team: team.name }
        });
      } else {
        // Create new permission
        const permission = permissionRepo.create({
          user: targetUser,
          team: team,
          role: role
        });
        await permissionRepo.save(permission);
        res.status(201).json({ 
          message: "Permission assigned successfully",
          permission: { userId, teamId, role, organization: organization.name, team: team.name }
        });
      }
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: "Internal server error" });
    }
  }
);

// Legacy endpoints for backward compatibility (using organization ID)
// These will be deprecated in favor of organization name-based endpoints

// Get teams by organization ID (any authenticated user)
router.get("/organizations/:orgId/teams", authMiddleware, getUserMiddleware, async (req, res) => {
  try {
    const { orgId } = req.params;

    const teamRepo = AppDataSource.getRepository(Team);
    const teams = await teamRepo.find({
      where: { organization: { id: parseInt(orgId) } },
      relations: ["organization"]
    });

    res.json({ teams });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// Create team (Admin only in the organization) - Legacy endpoint
router.post("/teams", authMiddleware, getUserMiddleware, async (req, res) => {
  try {
    const { name, organizationId } = req.body;

    if (!name || !organizationId) {
      return res.status(400).json({ message: "Team name and organization ID are required" });
    }

    const orgRepo = AppDataSource.getRepository(Organization);
    const teamRepo = AppDataSource.getRepository(Team);

    // Check if organization exists
    const organization = await orgRepo.findOne({ where: { id: organizationId } });
    if (!organization) {
      return res.status(404).json({ message: "Organization not found" });
    }

    // Check if team already exists in the organization
    const existingTeam = await teamRepo.findOne({ 
      where: { name, organization: { id: organizationId } }
    });
    if (existingTeam) {
      return res.status(400).json({ message: "Team already exists in this organization" });
    }

    const team = teamRepo.create({ name, organization });
    await teamRepo.save(team);

    res.status(201).json({ 
      message: "Team created successfully", 
      team: { id: team.id, name: team.name, organization: organization.name }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
});

// Assign permission to user (Admin only in the organization) - Legacy endpoint
router.post("/permissions", authMiddleware, getUserMiddleware, async (req, res) => {
  try {
    const { userId, teamId, role } = req.body;

    if (!userId || !teamId || !role) {
      return res.status(400).json({ message: "User ID, team ID, and role are required" });
    }

    if (!["Viewer", "Manager", "Admin"].includes(role)) {
      return res.status(400).json({ message: "Role must be Viewer, Manager, or Admin" });
    }

    const userRepo = AppDataSource.getRepository(User);
    const teamRepo = AppDataSource.getRepository(Team);
    const permissionRepo = AppDataSource.getRepository(Permission);

    // Check if target user exists
    const targetUser = await userRepo.findOne({ where: { id: userId } });
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Check if team exists
    const team = await teamRepo.findOne({ 
      where: { id: teamId },
      relations: ["organization"]
    });
    if (!team) {
      return res.status(404).json({ message: "Team not found" });
    }

    // Check if permission already exists
    const existingPermission = await permissionRepo.findOne({
      where: { user: { id: userId }, team: { id: teamId } }
    });

    if (existingPermission) {
      // Update existing permission
      existingPermission.role = role;
      await permissionRepo.save(existingPermission);
      res.json({ 
        message: "Permission updated successfully",
        permission: { userId, teamId, role, organization: team.organization.name, team: team.name }
      });
    } else {
      // Create new permission
      const permission = permissionRepo.create({
        user: targetUser,
        team: team,
        role: role
      });
      await permissionRepo.save(permission);
      res.status(201).json({ 
        message: "Permission assigned successfully",
        permission: { userId, teamId, role, organization: team.organization.name, team: team.name }
      });
    }
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Internal server error" });
  }
});

export default router;
