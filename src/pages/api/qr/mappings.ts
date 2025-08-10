import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { QRCodeQueries } from '../../../lib/queries/qr-codes';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { apiRateLimit } from '../../../lib/rate-limit';
import { requirePermissions, Permission } from '../../../lib/rbac';
import { validateRequest } from '../../../lib/validation';
import { qrCodeSchema } from '../../../lib/validation';
import { z } from 'zod';

const mappingSearchSchema = z.object({
  code: qrCodeSchema.optional(),
  business_name: z.string().optional(),
  target_url: z.string().optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
});

const bulkDeleteSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(100),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    return await handleGetMappings(req, res);
  } else if (req.method === 'DELETE') {
    return await handleBulkDelete(req, res);
  } else {
    return ApiErrorHandler.sendError(res, new ApiException(
      `Method ${req.method} Not Allowed`,
      ApiErrorCode.METHOD_NOT_ALLOWED
    ), req, req.user?.id);
  }
}

async function handleGetMappings(req: NextApiRequest, res: NextApiResponse) {
  // Validate query parameters
  const filters = validateRequest(mappingSearchSchema, {
    ...req.query,
    page: req.query.page ? parseInt(req.query.page as string) : 1,
    limit: req.query.limit ? parseInt(req.query.limit as string) : 20,
  });

  // Convert to QR code filters format
  const qrFilters = {
    code: filters.code,
    business_name: filters.business_name,
    page: filters.page,
    limit: filters.limit,
    sort_by: 'created_at',
    sort_order: 'DESC' as const,
  };

  const result = await QRCodeQueries.getList(qrFilters);

  // Transform data to focus on mapping information
  const mappings = result.data.map(qr => ({
    id: qr.id,
    code: qr.code,
    full_url: qr.full_url,
    target_url: qr.target_url,
    business_name: qr.business_name,
    business_type: qr.business_type,
    is_active: qr.is_active,
    scan_count: qr.scan_count,
    created_at: qr.created_at,
    updated_at: qr.updated_at,
  }));

  // Log activity
  await AuditLogger.logQrCode(
    AuditAction.QR_VIEW,
    req,
    req.user?.id,
    null,
    { filters }
  );

  return ApiErrorHandler.sendSuccess(res, mappings, 'QR code mappings fetched successfully', result.pagination);
}

async function handleBulkDelete(req: NextApiRequest, res: NextApiResponse) {
  // Validate request body
  const data = validateRequest(bulkDeleteSchema, req.body);

  // Get QR codes before deletion for logging
  const qrCodes = await Promise.all(
    data.ids.map(id => QRCodeQueries.getById(id))
  );

  const existingCodes = qrCodes.filter(qr => qr !== null);
  const deletedCount = await QRCodeQueries.bulkDelete(data.ids);

  // Log activity
  await AuditLogger.logQrCode(
    AuditAction.QR_BULK_DELETE,
    req,
    req.user?.id,
    null,
    {
      requested_ids: data.ids,
      deleted_count: deletedCount,
      deleted_codes: existingCodes.map(qr => ({
        id: qr!.id,
        code: qr!.code,
        business_name: qr!.business_name,
      })),
    }
  );

  return ApiErrorHandler.sendSuccess(res, {
    requested: data.ids.length,
    deleted: deletedCount,
  }, `Successfully deleted ${deletedCount} QR codes`);
}

export default apiMiddleware({
  allowedMethods: ['GET', 'DELETE'],
  requireAuth: true,
})(apiRateLimit(requirePermissions(Permission.UPDATE_QR)(handler)));