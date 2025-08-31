// src/middleware/checkRole.js
import { AppDataSource } from ".././config/data-source.js";
import { User } from ".././entities/User.js";
import { Organization } from ".././entities/Organization.js";
import { Team } from ".././entities/Team.js";
import jwt from "jsonwebtoken";

/**
 * Middleware to check if a user has required role in a given org/team
 * @param {string} level - like "AddictiveLearn" (org name) or ":teamName" (team name) or ":orgName" (org name)
 * @param {string} requiredRole - like "Admin" | "Manager" | "Viewer"
 */
export function checkRole(level, requiredRole) {
  return async function (req, res, next) {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader) {
        return res.status(401).json({ message: "Missing Authorization header" });
      }

      const token = authHeader.split(" ")[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "secret");

      // load user from DB with permissions and related data
      const userRepo = AppDataSource.getRepository(User);
      const user = await userRepo.findOne({
        where: { id: decoded.id },
        relations: ["permissions", "permissions.team", "permissions.team.organization"],
      });

      if (!user) return res.status(404).json({ message: "User not found" });

      // Determine the type of access check and get the name
      let checkType = 'organization'; // default
      let nameToCheck;
      
      if (level.startsWith(':')) {
        // Dynamic parameter - extract from URL params
        const paramName = level.substring(1); // Remove the ':' prefix
        nameToCheck = req.params[paramName];
        
        if (!nameToCheck) {
          return res.status(400).json({ 
            message: `Missing required parameter: ${paramName}` 
          });
        }

        // Determine if it's a team or organization check based on the parameter name
        if (paramName === 'teamName') {
          checkType = 'team';
        } else if (paramName === 'orgName') {
          checkType = 'organization';
        }
      } else {
        // Static name - assume organization
        nameToCheck = level;
        checkType = 'organization';
      }

      let matchingPermission;
      let targetEntity;

      if (checkType === 'team') {
        // Check team-based access
        const teamRepo = AppDataSource.getRepository(Team);
        const team = await teamRepo.findOne({
          where: { name: nameToCheck },
          relations: ["organization"]
        });

        if (!team) {
          return res.status(404).json({ 
            message: `Team not found: ${nameToCheck}` 
          });
        }

        targetEntity = team;

        // Check if user has permission for the given team
        matchingPermission = user.permissions.find(p => 
          p.team.id === team.id
        );

        if (!matchingPermission) {
          return res.status(403).json({ 
            message: `No permission found for team: ${nameToCheck}`,
            teamId: team.id,
            teamName: team.name,
            organization: team.organization.name
          });
        }
      } else {
        // Check organization-based access
        const orgRepo = AppDataSource.getRepository(Organization);
        const organization = await orgRepo.findOne({ 
          where: { name: nameToCheck } 
        });

        if (!organization) {
          return res.status(404).json({ 
            message: `Organization not found: ${nameToCheck}` 
          });
        }

        targetEntity = organization;

        // Check if user has permission for the given organization
        // Find the highest role the user has in this organization
        const hierarchy = ["Viewer", "Manager", "Admin"];
        const userPermissionsInOrg = user.permissions.filter(p => 
          p.team.organization.id === organization.id
        );

        if (userPermissionsInOrg.length === 0) {
          return res.status(403).json({ 
            message: `No permission found for organization: ${nameToCheck}`,
            organizationId: organization.id,
            organizationName: organization.name
          });
        }

        // Get the highest role the user has in this organization
        matchingPermission = userPermissionsInOrg.sort((a, b) => 
          hierarchy.indexOf(b.role) - hierarchy.indexOf(a.role)
        )[0];
      }

      // simple role hierarchy
      const hierarchy = ["Viewer", "Manager", "Admin"];

      const userRank = hierarchy.indexOf(matchingPermission.role);
      const requiredRank = hierarchy.indexOf(requiredRole);

      if (userRank >= requiredRank) {
        req.user = user; // attach user
        req.targetEntity = targetEntity; // attach target entity (org or team) for use in route handlers
        next();
      } else {
        const errorDetails = checkType === 'team' ? {
          teamId: targetEntity.id,
          teamName: targetEntity.name,
          organization: targetEntity.organization.name,
          userRole: matchingPermission.role,
          requiredRole: requiredRole
        } : {
          organizationId: targetEntity.id,
          organizationName: targetEntity.name,
          userRole: matchingPermission.role,
          requiredRole: requiredRole
        };

        return res.status(403).json({ 
          message: `Insufficient role: ${matchingPermission.role}. Required: ${requiredRole}`,
          ...errorDetails
        });
      }

    } catch (err) {
      console.error(err);
      return res.status(401).json({ message: "Invalid token" });
    }
  };
}
