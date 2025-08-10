import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiException, ApiErrorCode } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { QRCodeQueries } from '../../../lib/queries/qr-codes';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { apiRateLimit } from '../../../lib/rate-limit';
import { requirePermissions, Permission } from '../../../lib/rbac';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const { id } = req.query;
    if (!id || typeof id !== 'string') {
      throw new ApiException('QR code ID is required', ApiErrorCode.BAD_REQUEST);
    }

    const qrCode = await QRCodeQueries.getById(id);
    if (!qrCode) {
      throw new ApiException('QR code not found', ApiErrorCode.NOT_FOUND);
    }

    // For PUT method: update QR code
    if (req.method === 'PUT') {
      const updatedQrCode = await QRCodeQueries.update(id, req.body);
      await AuditLogger.logQrCode(
        AuditAction.QR_UPDATE,
        req,
        req.user?.id,
        id,
        { original_data: qrCode, updated_data: req.body }
      );
      return ApiErrorHandler.sendSuccess(res, updatedQrCode, 'QR code updated successfully');
    } else if (req.method === 'DELETE') {
      // For DELETE method: delete QR code
      await QRCodeQueries.delete(id);
      await AuditLogger.logQrCode(
        AuditAction.QR_DELETE,
        req,
        req.user?.id,
        id,
        { qr_code_id: id }
      );
      return ApiErrorHandler.sendSuccess(res, null, 'QR code deleted successfully');
    } else if (req.method === 'GET') {
      // For GET method: retrieve QR code
      await AuditLogger.logQrCode(
        AuditAction.QR_VIEW,
        req,
        req.user?.id,
        id,
        { qr_code_id: id }
      );
      return ApiErrorHandler.sendSuccess(res, qrCode, 'QR code fetched successfully');
    }

    // If method is not handled, return 405
    ApiErrorHandler.sendError(res, new ApiException(
      `Method ${req.method} Not Allowed`,
      ApiErrorCode.METHOD_NOT_ALLOWED
    ), req, req.user?.id);
  } catch (error) {
    console.error(`Error handling QR code API for ${req.query.id}:`, error);
    ApiErrorHandler.sendError(res, error, req, req.user?.id);
  }
}

export default apiMiddleware({
  allowedMethods: ['GET', 'PUT', 'DELETE'],
  requireAuth: true,
})(apiRateLimit(requirePermissions(Permission.READ_QR)(handler)));