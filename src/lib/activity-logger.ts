import { NextApiRequest } from 'next';
import { db } from './db';
import { AuthenticatedApiRequest } from '@/types/api';

// Activity log interface
export interface ActivityLogEntry {
  user_id: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  details?: any;
  ip_address?: string;
  user_agent?: string;
}

// Activity logger class
export class ActivityLogger {
  // Log user activity
  static async log(entry: ActivityLogEntry): Promise<void> {
    try {
      const query = `
        INSERT INTO activity_logs (
          user_id, action, resource_type, resource_id, 
          details, ip_address, user_agent, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      `;
      
      await db.query(query, [
        entry.user_id,
        entry.action,
        entry.resource_type,
        entry.resource_id,
        entry.details ? JSON.stringify(entry.details) : null,
        entry.ip_address,
        entry.user_agent,
      ]);
    } catch (error) {
      console.error('Failed to log activity:', error);
      // Don't throw error to avoid breaking the main operation
    }
  }

  // Log activity from API request
  static async logFromRequest(
    req: AuthenticatedApiRequest,
    action: string,
    resource_type: string,
    resource_id?: string,
    details?: any
  ): Promise<void> {
    const ip_address = req.headers['x-forwarded-for'] as string || 
                      req.headers['x-real-ip'] as string || 
                      req.connection?.remoteAddress || 
                      'unknown';
    
    const user_agent = req.headers['user-agent'] || 'unknown';

    await this.log({
      user_id: req.user.id,
      action,
      resource_type,
      resource_id,
      details,
      ip_address,
      user_agent,
    });
  }

  // Get activity logs with pagination
  static async getActivityLogs(
    filters: {
      user_id?: string;
      action?: string;
      resource_type?: string;
      date_from?: string;
      date_to?: string;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{
    logs: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const {
      user_id,
      action,
      resource_type,
      date_from,
      date_to,
      page = 1,
      limit = 20,
    } = filters;

    const offset = (page - 1) * limit;
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    // Build WHERE conditions
    if (user_id) {
      conditions.push(`al.user_id = $${paramIndex++}`);
      params.push(user_id);
    }

    if (action) {
      conditions.push(`al.action ILIKE $${paramIndex++}`);
      params.push(`%${action}%`);
    }

    if (resource_type) {
      conditions.push(`al.resource_type = $${paramIndex++}`);
      params.push(resource_type);
    }

    if (date_from) {
      conditions.push(`al.created_at >= $${paramIndex++}`);
      params.push(date_from);
    }

    if (date_to) {
      conditions.push(`al.created_at <= $${paramIndex++}`);
      params.push(date_to);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM activity_logs al
      ${whereClause}
    `;
    const countResult = await db.queryOne<{ total: string }>(countQuery, params);
    const total = parseInt(countResult?.total || '0');

    // Get paginated results
    const dataQuery = `
      SELECT 
        al.id,
        al.user_id,
        al.action,
        al.resource_type,
        al.resource_id,
        al.details,
        al.ip_address,
        al.user_agent,
        al.created_at,
        u.name as user_name,
        u.email as user_email
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      ${whereClause}
      ORDER BY al.created_at DESC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;
    
    params.push(limit, offset);
    const logs = await db.query(dataQuery, params);

    const totalPages = Math.ceil(total / limit);

    return {
      logs,
      total,
      page,
      limit,
      totalPages,
    };
  }

  // Get user activity summary
  static async getUserActivitySummary(
    user_id: string,
    days: number = 30
  ): Promise<{
    total_actions: number;
    actions_by_type: Array<{ action: string; count: number }>;
    recent_actions: any[];
  }> {
    const dateFrom = new Date();
    dateFrom.setDate(dateFrom.getDate() - days);

    // Get total actions
    const totalQuery = `
      SELECT COUNT(*) as total
      FROM activity_logs
      WHERE user_id = $1 AND created_at >= $2
    `;
    const totalResult = await db.queryOne<{ total: string }>(totalQuery, [user_id, dateFrom.toISOString()]);
    const total_actions = parseInt(totalResult?.total || '0');

    // Get actions by type
    const actionsQuery = `
      SELECT action, COUNT(*) as count
      FROM activity_logs
      WHERE user_id = $1 AND created_at >= $2
      GROUP BY action
      ORDER BY count DESC
      LIMIT 10
    `;
    const actions_by_type = await db.query<{ action: string; count: string }>(actionsQuery, [user_id, dateFrom.toISOString()]);

    // Get recent actions
    const recentQuery = `
      SELECT action, resource_type, resource_id, created_at
      FROM activity_logs
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 10
    `;
    const recent_actions = await db.query(recentQuery, [user_id]);

    return {
      total_actions,
      actions_by_type: actions_by_type.map(a => ({ action: a.action, count: parseInt(a.count) })),
      recent_actions,
    };
  }
}

// Middleware to automatically log API actions
export function withActivityLogging(
  action: string,
  resource_type: string,
  getResourceId?: (req: AuthenticatedApiRequest) => string | undefined
) {
  return function (
    handler: (req: AuthenticatedApiRequest, res: any) => Promise<void>
  ) {
    return async (req: AuthenticatedApiRequest, res: any) => {
      try {
        // Execute the handler first
        await handler(req, res);

        // Log the activity if the request was successful
        if (res.statusCode < 400) {
          const resource_id = getResourceId ? getResourceId(req) : undefined;
          await ActivityLogger.logFromRequest(req, action, resource_type, resource_id);
        }
      } catch (error) {
        // Still try to log the failed attempt
        try {
          const resource_id = getResourceId ? getResourceId(req) : undefined;
          await ActivityLogger.logFromRequest(
            req, 
            `${action}_failed`, 
            resource_type, 
            resource_id,
            { error: error instanceof Error ? error.message : 'Unknown error' }
          );
        } catch (logError) {
          console.error('Failed to log failed activity:', logError);
        }
        
        throw error;
      }
    };
  };
}