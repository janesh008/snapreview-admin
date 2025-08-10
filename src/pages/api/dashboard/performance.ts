import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { AnalyticsQueries } from '../../../lib/queries/analytics';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { requirePermissions, Permission } from '../../../lib/rbac';
import { validateRequest } from '../../../lib/validation';
import { z } from 'zod';

// Validation schema for performance request
const performanceRequestSchema = z.object({
  type: z.enum(['qr_codes', 'customers', 'business_types', 'locations']).default('qr_codes'),
  limit: z.number().int().min(1).max(100).default(20),
});

type PerformanceRequest = z.infer<typeof performanceRequestSchema>;

// Cache configuration
const CACHE_TTL = 15 * 60 * 1000; // 15 minutes for performance data
const cache = new Map<string, { data: any; timestamp: number }>();

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    try {
      const metrics = await AnalyticsQueries.getQRCodePerformance();
      await AuditLogger.logApiAccess(req, req.user?.id, {
        action: AuditAction.VIEW_DASHBOARD,
        resource_type: ResourceType.API,
        description: 'User viewed dashboard performance metrics.',
      });
      ApiErrorHandler.sendSuccess(res, metrics, 'Performance metrics fetched successfully');
    } catch (error) {
      console.error('Error fetching performance metrics:', error);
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