import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../../lib/auth';
import { rateLimit } from '../../lib/rate-limit';
import { db } from '../../lib/db';
import { ApiErrorHandler } from '../../lib/api-error-handler';
import { Business } from '../../types/database';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== 'GET') {
      return res.status(405).json({
        success: false,
        error: 'Method not allowed',
        message: `Method ${req.method} not allowed`,
      });
    }

    // Get query parameters for filtering and pagination
    const {
      search,
      type,
      location,
      limit = '50',
      offset = '0',
    } = req.query;

    // Build query conditions
    const conditions: string[] = ['b.is_active = true'];
    const params: any[] = [];
    let paramIndex = 1;

    if (search && typeof search === 'string') {
      conditions.push(`b.name ILIKE $${paramIndex++}`);
      params.push(`%${search}%`);
    }

    if (type && typeof type === 'string') {
      conditions.push(`b.type = $${paramIndex++}`);
      params.push(type);
    }

    if (location && typeof location === 'string') {
      conditions.push(`b.location ILIKE $${paramIndex++}`);
      params.push(`%${location}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Execute query
    const query = `
      SELECT 
        b.id,
        b.name,
        b.type,
        b.location,
        b.email,
        b.phone,
        b.created_at,
        b.updated_at
      FROM businesses b
      ${whereClause}
      ORDER BY b.name ASC
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;

    params.push(parseInt(limit as string), parseInt(offset as string));

    const businesses = await db.query<Business>(query, params);

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total
      FROM businesses b
      ${whereClause}
    `;

    const countResult = await db.queryOne<{ total: string }>(
      countQuery,
      params.slice(0, -2) // Remove limit and offset params
    );

    const total = parseInt(countResult?.total || '0');
    const limitNum = parseInt(limit as string);
    const offsetNum = parseInt(offset as string);

    return res.status(200).json({
      success: true,
      data: businesses,
      pagination: {
        total,
        limit: limitNum,
        offset: offsetNum,
        hasMore: offsetNum + limitNum < total,
      },
      message: `Retrieved ${businesses.length} businesses`,
    });
  } catch (error) {
    return await ApiErrorHandler.sendError(res, error, req, (req as any).user?.id);
  }
}

export default rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 100, // Allow more requests for business lookup
})(
  withAuth([UserRole.QR_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN])(handler)
);