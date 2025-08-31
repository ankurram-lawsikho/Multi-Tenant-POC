import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class LoggerService {
  constructor() {
    this.logDir = path.join(__dirname, '../logs');
    this.ensureLogDirectory();
  }

  ensureLogDirectory() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  getCurrentTimestamp() {
    return new Date().toISOString();
  }

  // Check if the request is for an API endpoint
  isApiEndpoint(url) {
    // Only log requests that start with /api/
    return url.startsWith('/api/');
  }

  // Check if the request should be excluded from logging
  shouldExcludeFromLogging(url) {
    const excludedPatterns = [
      '/api-docs',
      '/favicon',
      '.css',
      '.js',
      '.png',
      '.jpg',
      '.jpeg',
      '.gif',
      '.ico',
      '.svg',
      '.woff',
      '.woff2',
      '.ttf',
      '.eot'
    ];

    return excludedPatterns.some(pattern => url.includes(pattern));
  }

  formatUserInfo(user) {
    if (!user) {
      return {
        userId: null,
        email: null,
        name: null,
        organizations: [],
        teams: [],
        roles: []
      };
    }

    const organizations = [];
    const teams = [];
    const roles = [];

    if (user.permissions && user.permissions.length > 0) {
      user.permissions.forEach(permission => {
        if (permission.team && permission.team.organization) {
          organizations.push({
            id: permission.team.organization.id,
            name: permission.team.organization.name
          });
          
          teams.push({
            id: permission.team.id,
            name: permission.team.name,
            organizationId: permission.team.organization.id
          });
          
          roles.push({
            role: permission.role,
            teamId: permission.team.id,
            organizationId: permission.team.organization.id
          });
        }
      });
    }

    return {
      userId: user.id,
      email: user.email,
      name: `${user.firstName} ${user.lastName}`,
      organizations,
      teams,
      roles
    };
  }

  logRouteAccess(req, res, next) {
    const url = req.originalUrl || req.url;
    
    // Only log API endpoints, exclude static files and Swagger UI
    if (!this.isApiEndpoint(url) || this.shouldExcludeFromLogging(url)) {
      return next();
    }

    const timestamp = this.getCurrentTimestamp();
    const method = req.method;
    const ip = req.ip || req.connection.remoteAddress || req.headers['x-forwarded-for'];
    const userAgent = req.headers['user-agent'];
    
    // Get user info if available
    const userInfo = this.formatUserInfo(req.user);
    
    // Extract organization and team context from URL params or body - with safe access
    const orgId = req.params?.orgId || (req.body && req.body.organizationId) || null;
    const teamId = req.params?.teamId || (req.body && req.body.teamId) || null;
    
    const logEntry = {
      timestamp,
      method,
      url,
      ip,
      userAgent,
      user: userInfo,
      context: {
        organizationId: orgId,
        teamId: teamId
      },
      requestBody: this.sanitizeRequestBody(req.body),
      requestParams: req.params || {},
      requestQuery: req.query || {}
    };

    // Log to console with more meaningful information
    const userDisplay = userInfo.email || 'Unauthenticated';
    const orgInfo = userInfo.organizations.length > 0 
      ? ` - Org: ${userInfo.organizations.map(org => org.name).join(', ')}`
      : '';
    const roleInfo = userInfo.roles.length > 0 
      ? ` - Role: ${userInfo.roles.map(r => r.role).join(', ')}`
      : '';
    
    console.log(`[${timestamp}] ${method} ${url} - User: ${userDisplay}${orgInfo}${roleInfo} - IP: ${ip}`);
    
    // Log to file
    this.writeToFile(logEntry);
    
    // Add response logging
    const originalSend = res.send;
    res.send = function(data) {
      logEntry.response = {
        statusCode: res.statusCode,
        data: typeof data === 'string' ? data : JSON.stringify(data)
      };
      logEntry.responseTime = new Date().toISOString();
      LoggerService.writeToFile(logEntry);
      originalSend.call(this, data);
    };

    next();
  }

  sanitizeRequestBody(body) {
    if (!body) return null;
    
    // Create a copy and remove sensitive fields
    const sanitized = { ...body };
    const sensitiveFields = ['password', 'token', 'authorization', 'secret'];
    
    sensitiveFields.forEach(field => {
      if (sanitized[field]) {
        sanitized[field] = '[REDACTED]';
      }
    });
    
    return sanitized;
  }

  writeToFile(logEntry) {
    const date = new Date().toISOString().split('T')[0];
    const logFile = path.join(this.logDir, `access-${date}.log`);
    
    const logLine = JSON.stringify(logEntry) + '\n';
    
    fs.appendFile(logFile, logLine, (err) => {
      if (err) {
        console.error('Error writing to log file:', err);
      }
    });
  }

  // Static method for easy access
  static writeToFile(logEntry) {
    const logger = new LoggerService();
    logger.writeToFile(logEntry);
  }

  // Method to get logs for a specific date
  getLogsForDate(date) {
    const logFile = path.join(this.logDir, `access-${date}.log`);
    
    if (!fs.existsSync(logFile)) {
      return [];
    }
    
    const content = fs.readFileSync(logFile, 'utf8');
    return content.split('\n')
      .filter(line => line.trim())
      .map(line => JSON.parse(line));
  }

  // Method to get all logs from all files
  getAllLogs(limit = 1000) {
    const logs = [];
    const files = fs.readdirSync(this.logDir)
      .filter(file => file.startsWith('access-'))
      .sort()
      .reverse(); // Most recent files first
    
    for (const file of files) {
      try {
        const content = fs.readFileSync(path.join(this.logDir, file), 'utf8');
        const fileLogs = content.split('\n')
          .filter(line => line.trim())
          .map(line => {
            try {
              return JSON.parse(line);
            } catch (e) {
              console.error('Error parsing log line:', e);
              return null;
            }
          })
          .filter(log => log !== null);
        
        logs.push(...fileLogs);
        
        if (logs.length >= limit) break;
      } catch (error) {
        console.error(`Error reading log file ${file}:`, error);
      }
    }
    
    // Sort by timestamp (newest first)
    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    return logs.slice(0, limit);
  }

  // Method to get logs for a specific user
  getLogsForUser(userId, limit = 100) {
    const logs = [];
    const files = fs.readdirSync(this.logDir)
      .filter(file => file.startsWith('access-'))
      .sort()
      .reverse();
    
    for (const file of files) {
      const content = fs.readFileSync(path.join(this.logDir, file), 'utf8');
      const fileLogs = content.split('\n')
        .filter(line => line.trim())
        .map(line => JSON.parse(line))
        .filter(log => log.user && log.user.userId === userId);
      
      logs.push(...fileLogs);
      
      if (logs.length >= limit) break;
    }
    
    return logs.slice(0, limit);
  }

  // Method to get logs for a specific organization
  getLogsForOrganization(orgId, limit = 100) {
    const logs = [];
    const files = fs.readdirSync(this.logDir)
      .filter(file => file.startsWith('access-'))
      .sort()
      .reverse();
    
    for (const file of files) {
      const content = fs.readFileSync(path.join(this.logDir, file), 'utf8');
      const fileLogs = content.split('\n')
        .filter(line => line.trim())
        .map(line => JSON.parse(line))
        .filter(log => 
          (log.context && log.context.organizationId == orgId) ||
          (log.user && log.user.organizations.some(org => org.id == orgId))
        );
      
      logs.push(...fileLogs);
      
      if (logs.length >= limit) break;
    }
    
    return logs.slice(0, limit);
  }

  // Method to get logs for a specific team
  getLogsForTeam(teamId, limit = 100) {
    const logs = [];
    const files = fs.readdirSync(this.logDir)
      .filter(file => file.startsWith('access-'))
      .sort()
      .reverse();
    
    for (const file of files) {
      const content = fs.readFileSync(path.join(this.logDir, file), 'utf8');
      const fileLogs = content.split('\n')
        .filter(line => line.trim())
        .map(line => JSON.parse(line))
        .filter(log => 
          (log.context && log.context.teamId == teamId) ||
          (log.user && log.user.teams.some(team => team.id == teamId))
        );
      
      logs.push(...fileLogs);
      
      if (logs.length >= limit) break;
    }
    
    return logs.slice(0, limit);
  }

  // Method to get logs for users in a specific organization
  getLogsForOrganizationUsers(orgId, limit = 100) {
    const logs = [];
    const files = fs.readdirSync(this.logDir)
      .filter(file => file.startsWith('access-'))
      .sort()
      .reverse();
    
    for (const file of files) {
      const content = fs.readFileSync(path.join(this.logDir, file), 'utf8');
      const fileLogs = content.split('\n')
        .filter(line => line.trim())
        .map(line => JSON.parse(line))
        .filter(log => 
          log.user && log.user.organizations.some(org => org.id == orgId)
        );
      
      logs.push(...fileLogs);
      
      if (logs.length >= limit) break;
    }
    
    return logs.slice(0, limit);
  }

  // Method to get logs for users in a specific team
  getLogsForTeamUsers(teamId, limit = 100) {
    const logs = [];
    const files = fs.readdirSync(this.logDir)
      .filter(file => file.startsWith('access-'))
      .sort()
      .reverse();
    
    for (const file of files) {
      const content = fs.readFileSync(path.join(this.logDir, file), 'utf8');
      const fileLogs = content.split('\n')
        .filter(line => line.trim())
        .map(line => JSON.parse(line))
        .filter(log => 
          log.user && log.user.teams.some(team => team.id == teamId)
        );
      
      logs.push(...fileLogs);
      
      if (logs.length >= limit) break;
    }
    
    return logs.slice(0, limit);
  }
}

export default new LoggerService();
