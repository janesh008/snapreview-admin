import { NextApiRequest, NextApiResponse } from 'next';
import { AnalyticsQueries } from '../../../lib/queries/analytics';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { requirePermissions, Permission } from '../../../lib/rbac';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const stats = await AnalyticsQueries.getDashboardStats();
      await AuditLogger.logApiAccess(req, req.user?.id, {
        action: AuditAction.VIEW_DASHBOARD,
        resource_type: ResourceType.API,
        description: 'User viewed dashboard stats.',
      });
      ApiErrorHandler.sendSuccess(res, stats, 'Dashboard stats fetched successfully');
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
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