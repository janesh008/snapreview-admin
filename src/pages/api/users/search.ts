import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth } from '@/lib/auth';
import { requirePermissions, Permission } from '@/lib/rbac';
import { db } from '@/lib/db';
import { ActivityLogger } from '@/lib/activity-logger';
import { AuthenticatedApiRequest } from '@/types/api';
import { UserWithRole } from '@/types/database';

// GET /api/users/search - Advanced user search
async function searchUsers(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const {
      q, // General search query
      role,
      active_since, // Users active since date
      created_since, // Users created since date
      has_activity, // Users with activity in last N days
      page = '1',
      limit = '20',
      sort_by = 'created_at',
      sort_order = 'DESC',
    } = req.query;

    const pageNum = parseInt(page as string) || 1;
    const limitNum = Math.min(parseInt(limit as string) || 20, 100);
    const offset = (pageNum - 1) * limitNum;

    const conditions: string[] = ['u.is_active = true'];
    const params: any[] = [];
    let paramIndex = 1;

    // General search query (searches name and email)
    if (q && typeof q === 'string' && q.trim()) {
      conditions.push(`(u.name ILIKE $${paramIndex} OR u.email ILIKE $${paramIndex})`);
      params.push(`%${q.trim()}%`);
      paramIndex++;
    }

    // Role filter
    if (role && typeof role === 'string') {
      conditions.push(`ur.role = $${paramIndex++}`);
      params.push(role);
    }

    // Active since filter (users who have activity since date)
    if (active_since && typeof active_since === 'string') {
      conditions.push(`EXISTS (
        SELECT 1 FROM activity_logs al 
        WHERE al.user_id = u.id AND al.created_at >= $${paramIndex++}
      )`);
      params.push(active_since);
    }

    // Created since filter
    if (created_since && typeof created_since === 'string') {
      conditions.push(`u.created_at >= $${paramIndex++}`);
      params.push(created_since);
    }

    // Has activity filter (users with activity in last N days)
    if (has_activity && typeof has_activity === 'string') {
      const days = parseInt(has_activity);
      if (!isNaN(days) && days > 0) {
        const dateThreshold = new Date();
        dateThreshold.setDate(dateThreshold.getDate() - days);
        
        conditions.push(`EXISTS (
          SELECT 1 FROM activity_logs al 
          WHERE al.user_id = u.id AND al.created_at >= $${paramIndex++}
        )`);
        params.push(dateThreshold.toISOString());
      }
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // Get total count
    const countQuery = `
      SELECT COUNT(DISTINCT u.id) as total
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      ${whereClause}
    `;
    const countResult = await db.queryOne<{ total: string }>(countQuery, params);
    const total = parseInt(countResult?.total || '0');

    // Build ORDER BY clause
    const validSortFields = ['name', 'email', 'created_at', 'updated_at'];
    const sortField = validSortFields.includes(sort_by as string) ? sort_by : 'created_at';
    const orderDirection = sort_order === 'ASC' ? 'ASC' : 'DESC';
    const orderClause = `ORDER BY u.${sortField} ${orderDirection}`;

    // Get search results with additional info
    const dataQuery = `
      SELECT DISTINCT
        u.id,
        u.email,
        u.name,
        u.image,
        u.created_at,
        u.updated_at,
        ur.role,
        (
          SELECT COUNT(*) 
          FROM activity_logs al 
          WHERE al.user_id = u.id 
          AND al.created_at >= NOW() - INTERVAL '30 days'
        ) as recent_activity_count,
        (
          SELECT MAX(al.created_at) 
          FROM activity_logs al 
          WHERE al.user_id = u.id
        ) as last_activity_at
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      ${whereClause}
      ${orderClause}
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;
    
    params.push(limitNum, offset);
    const users = await db.query<UserWithRole & { 
      recent_activity_count: string; 
      last_activity_at: string | null;
    }>(dataQuery, params);

    // Format results
    const formattedUsers = users.map(user => ({
      ...user,
      recent_activity_count: parseInt(user.recent_activity_count || '0'),
      last_activity_at: user.last_activity_at,
    }));

    const totalPages = Math.ceil(total / limitNum);

    // Log the search activity
    await ActivityLogger.logFromRequest(req, 'search_users', 'users', undefined, {
      search_query: q,
      filters: { role, active_since, created_since, has_activity },
      results_count: users.length,
    });

    res.status(200).json({
      success: true,
      data: formattedUsers,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages,
        hasNext: pageNum < totalPages,
        hasPrev: pageNum > 1,
      },
      search_info: {
        query: q || '',
        filters_applied: {
          role: role || null,
          active_since: active_since || null,
          created_since: created_since || null,
          has_activity: has_activity || null,
        },
      },
    });
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to search users',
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

  return requirePermissions(Permission.READ_USER)(searchUsers)(authenticatedReq, res);
}

export default withAuth()(handler);