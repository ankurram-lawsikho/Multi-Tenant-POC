import loggerService from '../services/loggerService.js';

export function routeLoggerMiddleware(req, res, next) {
  loggerService.logRouteAccess(req, res, next);
}
