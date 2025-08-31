import { Router } from "express";
import { authMiddleware, getUserMiddleware } from "../middleware/auth.js";
import loggerService from "../services/loggerService.js";

const router = Router();

// Single comprehensive log route - accessible by anyone
router.get("/", async (req, res) => {
  try {
    const { 
      date, 
      userId, 
      orgId, 
      teamId, 
      method, 
      url, 
      limit = 100,
      startDate,
      endDate 
    } = req.query;

    let logs = [];

    // If date is provided, get logs for that specific date
    if (date) {
      logs = loggerService.getLogsForDate(date);
    } else {
      // Get all logs from all files
      logs = loggerService.getAllLogs(parseInt(limit));
    }

    // Filter by user ID if provided
    if (userId) {
      logs = logs.filter(log => log.user && log.user.userId === parseInt(userId));
    }

    // Filter by organization ID if provided
    if (orgId) {
      logs = logs.filter(log => 
        (log.context && log.context.organizationId == orgId) ||
        (log.user && log.user.organizations.some(org => org.id == parseInt(orgId)))
      );
    }

    // Filter by team ID if provided
    if (teamId) {
      logs = logs.filter(log => 
        (log.context && log.context.teamId == teamId) ||
        (log.user && log.user.teams.some(team => team.id == parseInt(teamId)))
      );
    }

    // Filter by HTTP method if provided
    if (method) {
      logs = logs.filter(log => log.method.toLowerCase() === method.toLowerCase());
    }

    // Filter by URL pattern if provided
    if (url) {
      logs = logs.filter(log => log.url.includes(url));
    }

    // Filter by date range if provided
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      logs = logs.filter(log => {
        const logDate = new Date(log.timestamp);
        return logDate >= start && logDate <= end;
      });
    }

    // Apply limit
    logs = logs.slice(0, parseInt(limit));

    // Add summary statistics
    const summary = {
      totalLogs: logs.length,
      methods: {},
      statusCodes: {},
      users: {},
      organizations: {},
      teams: {}
    };

    logs.forEach(log => {
      // Count HTTP methods
      summary.methods[log.method] = (summary.methods[log.method] || 0) + 1;
      
      // Count status codes
      if (log.response && log.response.statusCode) {
        summary.statusCodes[log.response.statusCode] = (summary.statusCodes[log.response.statusCode] || 0) + 1;
      }
      
      // Count unique users
      if (log.user && log.user.userId) {
        summary.users[log.user.userId] = {
          email: log.user.email,
          name: log.user.name,
          count: (summary.users[log.user.userId]?.count || 0) + 1
        };
      }
      
      // Count organizations
      if (log.user && log.user.organizations) {
        log.user.organizations.forEach(org => {
          summary.organizations[org.id] = {
            name: org.name,
            count: (summary.organizations[org.id]?.count || 0) + 1
          };
        });
      }
      
      // Count teams
      if (log.user && log.user.teams) {
        log.user.teams.forEach(team => {
          summary.teams[team.id] = {
            name: team.name,
            organizationId: team.organizationId,
            count: (summary.teams[team.id]?.count || 0) + 1
          };
        });
      }
    });

    res.json({
      success: true,
      data: {
        logs,
        summary,
        filters: {
          date,
          userId,
          orgId,
          teamId,
          method,
          url,
          startDate,
          endDate,
          limit: parseInt(limit)
        }
      }
    });

  } catch (error) {
    console.error('Error fetching logs:', error);
    res.status(500).json({ 
      success: false,
      message: "Internal server error",
      error: error.message 
    });
  }
});

export default router;
