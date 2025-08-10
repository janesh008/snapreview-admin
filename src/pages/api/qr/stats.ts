import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { QRCodeQueries } from '../../../lib/queries/qr-codes';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { apiRateLimit } from '../../../lib/rate-limit';
import { requirePermissions, Permission } from '../../../lib/rbac';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    return await handleGetStats(req, res);
  } else {
    return ApiErrorHandler.sendError(res, new ApiException(
      `Method ${req.method} Not Allowed`,
      ApiErrorCode.METHOD_NOT_ALLOWED
    ), req, req.user?.id);
  }
}

async function handleGetStats(req: NextApiRequest, res: NextApiResponse) {
  // Get QR code statistics
  const stats = await QRCodeQueries.getStatistics();

  // Get trending QR codes (most scanned)
  const trending = await QRCodeQueries.getTrending(10);

  // Calculate additional metrics
  const activePercentage = stats.total_qr_codes > 0 
    ? Math.round((stats.active_qr_codes / stats.total_qr_codes) * 100)
    : 0;

  const avgScansPerCode = stats.total_qr_codes > 0
    ? Math.round((stats.total_scans / stats.total_qr_codes) * 100) / 100
    : 0;

  const scanGrowthToday = stats.scans_today;
  const scanGrowthWeek = stats.scans_this_week - stats.scans_today;
  const scanGrowthMonth = stats.scans_this_month - stats.scans_this_week;

  const responseData = {
    overview: {
      total_qr_codes: stats.total_qr_codes,
      active_qr_codes: stats.active_qr_codes,
      inactive_qr_codes: stats.total_qr_codes - stats.active_qr_codes,
      active_percentage: activePercentage,
      total_scans: stats.total_scans,
      avg_scans_per_code: avgScansPerCode,
    },
    scan_activity: {
      today: stats.scans_today,
      this_week: stats.scans_this_week,
      this_month: stats.scans_this_month,
      growth: {
        daily: scanGrowthToday,
        weekly: scanGrowthWeek,
        monthly: scanGrowthMonth,
      },
    },
    trending_codes: trending.map(qr => ({
      id: qr.id,
      code: qr.code,
      business_name: qr.business_name,
      business_type: qr.business_type,
      scan_count: qr.scan_count,
      created_at: qr.created_at,
    })),
    performance_metrics: {
      codes_with_scans: trending.length,
      codes_without_scans: stats.total_qr_codes - trending.length,
      scan_distribution: {
        high_activity: trending.filter(qr => qr.scan_count >= 100).length,
        medium_activity: trending.filter(qr => qr.scan_count >= 10 && qr.scan_count < 100).length,
        low_activity: trending.filter(qr => qr.scan_count > 0 && qr.scan_count < 10).length,
        no_activity: stats.total_qr_codes - trending.length,
      },
    },
  };

  // Log activity
  await AuditLogger.logQrCode({
    user_id: (req as any).user.id,
    action: AuditAction.VIEW_DASHBOARD,
    resource_type: ResourceType.QR_CODE,
    details: { 
      total_codes: stats.total_qr_codes,
      total_scans: stats.total_scans,
    },
    ip_address: req.socket.remoteAddress,
    user_agent: req.headers['user-agent'],
  });

  return ApiErrorHandler.sendSuccess(res, responseData, 'QR code statistics fetched successfully');
}

export default apiMiddleware({
  allowedMethods: ['GET'],
  requireAuth: true,
})(apiRateLimit(requirePermissions(Permission.VIEW_DASHBOARD)(handler)));