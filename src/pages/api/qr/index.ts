import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { QRCodeQueries } from '../../../lib/queries/qr-codes';
import { validateCreateQrCode } from '../../../lib/validation';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { apiRateLimit } from '../../../lib/rate-limit';
import { requirePermissions, Permission } from '../../../lib/rbac';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    try {
      const newQrCode = await QRCodeQueries.create(req.body);
      await AuditLogger.logQrCode(
        AuditAction.QR_CREATE,
        req,
        req.user?.id,
        newQrCode.id,
        newQrCode
      );
      ApiErrorHandler.sendSuccess(res, newQrCode, 'QR code created successfully', req.requestId);
    } catch (error) {
      console.error('Error creating QR code:', error);
      ApiErrorHandler.sendError(res, error, req, req.user?.id, req.requestId);
    }
  } else if (req.method === 'GET') {
    try {
      const qrCodes = await QRCodeQueries.getList({});
      await AuditLogger.logApiAccess(req, req.user?.id, {
        action: AuditAction.READ_QR,
        resource_type: ResourceType.QR_CODE,
        description: 'User viewed all QR codes.',
      });
      ApiErrorHandler.sendSuccess(res, qrCodes, 'QR codes fetched successfully', req.requestId);
    } catch (error) {
      console.error('Error fetching QR codes:', error);
      ApiErrorHandler.sendError(res, error, req, req.user?.id, req.requestId);
    }
  } else {
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
      message: `Method ${req.method} not allowed`,
    });
  }
}

export default apiMiddleware({
  allowedMethods: ['POST', 'GET'],
  requireAuth: true,
})(apiRateLimit(requirePermissions(Permission.READ_QR)(handler)));