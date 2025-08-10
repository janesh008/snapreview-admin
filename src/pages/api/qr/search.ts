import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { QRCodeQueries } from '../../../lib/queries/qr-codes';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { apiRateLimit } from '../../../lib/rate-limit';
import { requirePermissions, Permission } from '../../../lib/rbac';
import { z } from 'zod';

const advancedSearchSchema = z.object({
  query: z.string().optional(),
  code: z.string().optional(),
  business_name: z.string().optional(),
  business_type: z.string().optional(),
  target_url: z.string().optional(),
  is_active: z.boolean().optional(),
  created_from: z.string().datetime().optional(),
  created_to: z.string().datetime().optional(),
  min_scans: z.number().int().min(0).optional(),
  max_scans: z.number().int().min(0).optional(),
  scan_activity: z.enum(['active', 'inactive', 'all']).default('all'),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  sort_by: z.enum(['created_at', 'updated_at', 'scan_count', 'code', 'business_name']).default('created_at'),
  sort_order: z.enum(['ASC', 'DESC']).default('DESC'),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    return await handleAdvancedSearch(req, res);
  } else {
    return ApiErrorHandler.sendError(res, new ApiException(
      `Method ${req.method} Not Allowed`,
      ApiErrorCode.METHOD_NOT_ALLOWED
    ), req, req.user?.id);
  }
}

async function handleAdvancedSearch(req: NextApiRequest, res: NextApiResponse) {
  // Validate query parameters
  const searchParams = validateRequest(advancedSearchSchema, {
    ...req.query,
    page: req.query.page ? parseInt(req.query.page as string) : 1,
    limit: req.query.limit ? parseInt(req.query.limit as string) : 20,
    is_active: req.query.is_active ? req.query.is_active === 'true' : undefined,
    min_scans: req.query.min_scans ? parseInt(req.query.min_scans as string) : undefined,
    max_scans: req.query.max_scans ? parseInt(req.query.max_scans as string) : undefined,
  });

  // Convert advanced search params to QR code filters
  const filters = {
    code: searchParams.code || (searchParams.query ? searchParams.query : undefined),
    business_name: searchParams.business_name || (searchParams.query ? searchParams.query : undefined),
    is_active: searchParams.is_active,
    created_from: searchParams.created_from,
    created_to: searchParams.created_to,
    min_scans: searchParams.min_scans,
    max_scans: searchParams.max_scans,
    page: searchParams.page,
    limit: searchParams.limit,
    sort_by: searchParams.sort_by,
    sort_order: searchParams.sort_order,
  };

  // Apply scan activity filter
  if (searchParams.scan_activity === 'active') {
    filters.min_scans = Math.max(filters.min_scans || 0, 1);
  } else if (searchParams.scan_activity === 'inactive') {
    filters.max_scans = 0;
  }

  const result = await QRCodeQueries.getList(filters);

  // Enhance results with additional search metadata
  const enhancedData = result.data.map(qr => ({
    ...qr,
    scan_status: qr.scan_count > 0 ? 'active' : 'inactive',
    days_since_created: Math.floor(
      (new Date().getTime() - new Date(qr.created_at).getTime()) / (1000 * 60 * 60 * 24)
    ),
    avg_scans_per_day: qr.scan_count > 0 ? 
      qr.scan_count / Math.max(1, Math.floor(
        (new Date().getTime() - new Date(qr.created_at).getTime()) / (1000 * 60 * 60 * 24)
      )) : 0,
  }));

  // Log activity
  await AuditLogger.logQrCode({
    user_id: (req as any).user.id,
    action: AuditAction.SEARCH_QR,
    resource_type: ResourceType.QR_CODE,
    details: { 
      search_params: searchParams,
      results_count: result.data.length,
    },
    ip_address: req.socket.remoteAddress,
    user_agent: req.headers['user-agent'],
  });

  return ApiErrorHandler.sendSuccess(res, enhancedData, 'QR codes search successful', result.pagination);
}

export default apiMiddleware({
  allowedMethods: ['GET'],
  requireAuth: true,
})(apiRateLimit(requirePermissions(Permission.READ_QR)(handler)));