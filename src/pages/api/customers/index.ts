import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../../../lib/auth';
import { db } from '../../../lib/db';
import { validateRequest, customerFiltersSchema, CustomerFiltersRequest } from '../../../lib/validation';
import { PaginatedApiResponse, CustomerAnalytics } from '../../../types/database';

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    // Validate query parameters
    const filters = validateRequest(customerFiltersSchema, {
      ...req.query,
      page: req.query.page ? parseInt(req.query.page as string) : 1,
      limit: req.query.limit ? parseInt(req.query.limit as string) : 20,
      min_reviews: req.query.min_reviews ? parseInt(req.query.min_reviews as string) : undefined,
      max_reviews: req.query.max_reviews ? parseInt(req.query.max_reviews as string) : undefined,
    });

    // Build the base query for customer analytics
    let query = `
      SELECT 
        b.id as customer_id,
        b.name as customer_name,
        bt.name as business_type,
        b.address as location,
        COUNT(DISTINCT qc.id) as total_qr_codes,
        COALESCE(SUM(qc.scan_count), 0) as total_scans,
        COUNT(DISTINCT CASE WHEN r.rating >= 4 THEN r.id END) as positive_reviews,
        COUNT(DISTINCT CASE WHEN r.rating < 4 THEN r.id END) as negative_reviews,
        COUNT(DISTINCT CASE WHEN r.is_filtered = true THEN r.id END) as filtered_reviews,
        MAX(GREATEST(qc.updated_at, r.created_at)) as last_activity
      FROM businesses b
      LEFT JOIN business_types bt ON b.business_type_id = bt.id
      LEFT JOIN qr_codes qc ON b.id = qc.business_id
      LEFT JOIN reviews r ON b.id = r.business_id
    `;

    const queryParams: any[] = [];
    const whereConditions: string[] = [];
    let paramIndex = 1;

    // Apply filters
    if (filters.name) {
      whereConditions.push(`b.name ILIKE $${paramIndex}`);
      queryParams.push(`%${filters.name}%`);
      paramIndex++;
    }

    if (filters.business_type) {
      whereConditions.push(`bt.name ILIKE $${paramIndex}`);
      queryParams.push(`%${filters.business_type}%`);
      paramIndex++;
    }

    if (filters.location) {
      whereConditions.push(`b.address ILIKE $${paramIndex}`);
      queryParams.push(`%${filters.location}%`);
      paramIndex++;
    }

    if (filters.date_from) {
      whereConditions.push(`b.created_at >= $${paramIndex}`);
      queryParams.push(filters.date_from);
      paramIndex++;
    }

    if (filters.date_to) {
      whereConditions.push(`b.created_at <= $${paramIndex}`);
      queryParams.push(filters.date_to);
      paramIndex++;
    }

    // Add WHERE clause if there are conditions
    if (whereConditions.length > 0) {
      query += ` WHERE ${whereConditions.join(' AND ')}`;
    }

    // Add GROUP BY clause
    query += ` GROUP BY b.id, b.name, bt.name, b.address`;

    // Apply review volume filters (HAVING clause)
    const havingConditions: string[] = [];
    
    if (filters.min_reviews !== undefined) {
      havingConditions.push(`COUNT(DISTINCT r.id) >= $${paramIndex}`);
      queryParams.push(filters.min_reviews);
      paramIndex++;
    }

    if (filters.max_reviews !== undefined) {
      havingConditions.push(`COUNT(DISTINCT r.id) <= $${paramIndex}`);
      queryParams.push(filters.max_reviews);
      paramIndex++;
    }

    if (havingConditions.length > 0) {
      query += ` HAVING ${havingConditions.join(' AND ')}`;
    }

    // Add sorting
    const sortBy = filters.sort_by || 'last_activity';
    const sortOrder = filters.sort_order || 'DESC';
    
    // Validate sort field to prevent SQL injection
    const allowedSortFields = [
      'customer_name', 'business_type', 'location', 'total_qr_codes', 
      'total_scans', 'positive_reviews', 'negative_reviews', 'last_activity'
    ];
    
    if (allowedSortFields.includes(sortBy)) {
      query += ` ORDER BY ${sortBy} ${sortOrder}`;
    } else {
      query += ` ORDER BY last_activity DESC`;
    }

    // Get total count for pagination
    const countQuery = `
      SELECT COUNT(*) as total
      FROM (${query}) as subquery
    `;

    const totalResult = await db.queryOne<{ total: string }>(countQuery, queryParams);
    const total = parseInt(totalResult?.total || '0');

    // Add pagination
    const offset = ((filters.page || 1) - 1) * (filters.limit || 20);
    query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    queryParams.push(filters.limit || 20, offset);

    // Execute the main query
    const customers = await db.query<CustomerAnalytics>(query, queryParams);

    // Calculate pagination info
    const totalPages = Math.ceil(total / (filters.limit || 20));
    const hasNext = (filters.page || 1) < totalPages;
    const hasPrev = (filters.page || 1) > 1;

    return res.status(200).json({
      success: true,
      data: customers,
      pagination: {
        page: filters.page || 1,
        limit: filters.limit || 20,
        total,
        totalPages,
        hasNext,
        hasPrev,
      },
    });

  } catch (error) {
    console.error('Customer analytics API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

export default withAuth([UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ANALYST])(handler);