import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { AnalyticsQueries } from '../../../lib/queries/analytics';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { requirePermissions, Permission } from '../../../lib/rbac';

// Cache configuration
const CACHE_TTL = 10 * 60 * 1000; // 10 minutes for review data
let cachedData: { data: any; timestamp: number } | null = null;

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const reviews = await AnalyticsQueries.getReviewDistribution();
      await AuditLogger.logApiAccess(req, req.user?.id, {
        action: AuditAction.VIEW_DASHBOARD,
        resource_type: ResourceType.API,
        description: 'User viewed recent reviews.',
      });
      ApiErrorHandler.sendSuccess(res, reviews, 'Recent reviews fetched successfully');
    } catch (error) {
      console.error('Error fetching recent reviews:', error);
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