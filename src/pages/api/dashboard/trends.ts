import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { AnalyticsQueries } from '../../../lib/queries/analytics';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { requirePermissions, Permission } from '../../../lib/rbac';

// Cache configuration
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes for trends data
const cache = new Map<string, { data: any; timestamp: number }>();

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const trends = await AnalyticsQueries.getScanAnalytics();
      await AuditLogger.logApiAccess(req, req.user?.id, {
        action: AuditAction.VIEW_DASHBOARD,
        resource_type: ResourceType.API,
        description: 'User viewed dashboard trends.',
      });
      ApiErrorHandler.sendSuccess(res, trends, 'Dashboard trends fetched successfully');
    } catch (error) {
      console.error('Error fetching dashboard trends:', error);
      ApiErrorHandler.sendError(res, error, req, req.user?.id);
    }
  } else {
    ApiErrorHandler.sendError(res, new ApiException(
      `Method ${req.method} Not Allowed`,
      ApiErrorCode.METHOD_NOT_ALLOWED
    ), req, req.user?.id);
  }
}

export default apiMiddleware({
  allowedMethods: ['GET'],
  requireAuth: true,
})(requirePermissions(Permission.VIEW_DASHBOARD)(handler));