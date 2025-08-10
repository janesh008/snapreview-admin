import { NextApiRequest, NextApiResponse } from 'next';
import { validateRequest } from '../../../../lib/validation';
import { qrCodeSchema } from '../../../../lib/validation';
import { QRCodeQueries } from '../../../../lib/queries/qr-codes';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../../lib/api-error-handler';
import { apiMiddleware } from '../../../../lib/api-error-handler';
import { apiRateLimit } from '../../../../lib/rate-limit';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'POST') {
    return await handleScanTracking(req, res, req.query.code as string);
  } else {
    return ApiErrorHandler.sendError(res, new ApiException(
      `Method ${req.method} Not Allowed`,
      ApiErrorCode.METHOD_NOT_ALLOWED
    ), req, req.user?.id);
  }
}

async function handleScanTracking(req: NextApiRequest, res: NextApiResponse, code: string) {
  // Get QR code by code
  const qrCodeData = await QRCodeQueries.getByCode(code);

  if (!qrCodeData) {
    return ApiErrorHandler.sendError(res, new ApiException('QR code not found', ApiErrorCode.NOT_FOUND));
  }

  if (!qrCodeData.is_active) {
    return ApiErrorHandler.sendError(res, new ApiException('QR code is no longer active', ApiErrorCode.GONE));
  }

  // Record the scan
  const scanData = {
    ip_address: req.socket.remoteAddress || req.headers['x-forwarded-for'] as string || 'unknown',
    user_agent: req.headers['user-agent'] || 'unknown',
    location_data: req.body.location_data || null,
  };

  try {
    await QRCodeQueries.recordScan(qrCodeData.id, scanData);
  } catch (error) {
    // Log the error but don't fail the request - the redirect should still work
    console.error('Failed to record QR scan:', error);
  }

  // Return the target URL for redirect
  return ApiErrorHandler.sendSuccess(res, {
    code: qrCodeData.code,
    target_url: qrCodeData.target_url,
    business_name: qrCodeData.business_name,
    scan_count: qrCodeData.scan_count + 1, // Approximate new count
  }, 'Scan recorded successfully');
}

export default apiMiddleware({
  allowedMethods: ['POST'],
})(apiRateLimit(handler));