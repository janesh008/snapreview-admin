import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { QRCodeQueries } from '../../../lib/queries/qr-codes';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { bulkOperationRateLimit } from '../../../lib/rate-limit';
import { requirePermissions, Permission } from '../../../lib/rbac';
import { validateRequest } from '../../../lib/validation';
import { urlSchema, uuidSchema } from '../../../lib/validation';
import { z } from 'zod';

// CSV row validation schema
const csvRowSchema = z.object({
  business_id: uuidSchema,
  target_url: urlSchema,
});

const bulkImportSchema = z.object({
  csv_data: z.array(csvRowSchema).min(1).max(1000),
  skip_duplicates: z.boolean().default(true),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    return await handleBulkImport(req, res);
  } else {
    return ApiErrorHandler.sendError(res, new ApiException(
      `Method ${req.method} Not Allowed`,
      ApiErrorCode.METHOD_NOT_ALLOWED
    ), req, req.user?.id);
  }
}

async function handleBulkImport(req: NextApiRequest, res: NextApiResponse) {
  // Validate request body
  const data = validateRequest(bulkImportSchema, req.body);

  // Process bulk import
  const results = await QRCodeQueries.bulkImport(
    data.csv_data,
    (req as any).user?.id
  );

  // Log activity
  await AuditLogger.logQrCode(
    AuditAction.QR_BULK_CREATE,
    req,
    req.user?.id,
    undefined,
    { count: results.success, file_size: 0 } 
  );

  const statusCode = results.failed > 0 ? 207 : 201; // 207 Multi-Status if there were failures

  return ApiErrorHandler.sendSuccess(res, {
    total_processed: data.csv_data.length,
    successful_imports: results.success,
    failed_imports: results.failed,
    imported_codes: results.imported_codes,
    errors: results.errors,
  }, `Bulk import completed. ${results.success} successful, ${results.failed} failed.`);
}

export default apiMiddleware({
  allowedMethods: ['POST'],
  requireAuth: true,
  maxRequestSize: 5 * 1024 * 1024, // 5MB for CSV upload
})(bulkOperationRateLimit(requirePermissions(Permission.BULK_IMPORT_QR)(handler)));