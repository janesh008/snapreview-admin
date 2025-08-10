import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth } from '@/lib/auth';
import { requirePermissions, Permission } from '@/lib/rbac';
import { ActivityLogger } from '@/lib/activity-logger';
import { AuthenticatedApiRequest } from '@/types/api';

// GET /api/users/activity - Get activity logs
async function getActivity(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const {
      user_id,
      action,
      resource_type,
      date_from,
      date_to,
      page = '1',
      limit = '20',
    } = req.query;

    // Parse query parameters
    const filters = {
      user_id: user_id as string,
      action: action as string,
      resource_type: resource_type as string,
      date_from: date_from as string,
      date_to: date_to as string,
      page: parseInt(page as string) || 1,
      limit: Math.min(parseInt(limit as string) || 20, 100), // Max 100 per page
    };

    // Get activity logs
    const result = await ActivityLogger.getActivityLogs(filters);

    res.status(200).json({
      success: true,
      data: result.logs,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
        hasNext: result.page < result.totalPages,
        hasPrev: result.page > 1,
      },
    });
  } catch (error) {
    console.error('Get activity error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve activity logs',
    });
  }
}

// GET /api/users/activity/summary - Get user activity summary
async function getActivitySummary(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const { user_id, days = '30' } = req.query;

    if (!user_id || typeof user_id !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'User ID is required',
      });
    }

    const daysCount = parseInt(days as string) || 30;
    const summary = await ActivityLogger.getUserActivitySummary(user_id, daysCount);

    res.status(200).json({
      success: true,
      data: {
        user_id,
        period_days: daysCount,
        ...summary,
      },
    });
  } catch (error) {
    console.error('Get activity summary error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve activity summary',
    });
  }
}

// Main handler
async function handler(req: NextApiRequest, res: NextApiResponse) {
  const authenticatedReq = req as AuthenticatedApiRequest;

  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).json({
      success: false,
      error: `Method ${req.method} not allowed`,
    });
  }

  // Check if this is a summary request
  if (req.url?.includes('/summary')) {
    return requirePermissions(Permission.VIEW_AUDIT_LOGS)(getActivitySummary)(authenticatedReq, res);
  }

  return requirePermissions(Permission.VIEW_AUDIT_LOGS)(getActivity)(authenticatedReq, res);
}

export default withAuth()(handler);