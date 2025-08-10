import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../../../lib/auth';
import { db } from '../../../lib/db';
import { validateRequest, uuidSchema, customerAnalyticsRequestSchema } from '../../../lib/validation';
import { ApiResponse, CustomerAnalytics } from '../../../types/database';

interface CustomerDetailedAnalytics extends CustomerAnalytics {
  qr_codes: Array<{
    id: string;
    code: string;
    scan_count: number;
    created_at: string;
    is_active: boolean;
  }>;
  recent_scans: Array<{
    date: string;
    scan_count: number;
  }>;
  review_trends: Array<{
    date: string;
    positive_reviews: number;
    negative_reviews: number;
  }>;
}

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse<ApiResponse<CustomerDetailedAnalytics>>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const { id } = req.query;
    
    // Validate customer ID
    const customerId = validateRequest(uuidSchema, id);
    
    // Validate optional query parameters
    const { date_from, date_to } = validateRequest(customerAnalyticsRequestSchema.partial(), req.query);

    // Get basic customer analytics
    const customerQuery = `
      SELECT 
        b.id as customer_id,
        b.name as customer_name,
        bt.name as business_type,
        b.address as location,
        b.email,
        b.phone,
        COUNT(DISTINCT qc.id) as total_qr_codes,
        COALESCE(SUM(qc.scan_count), 0) as total_scans,
        COUNT(DISTINCT CASE WHEN r.rating >= 4 THEN r.id END) as positive_reviews,
        COUNT(DISTINCT CASE WHEN r.rating < 4 THEN r.id END) as negative_reviews,
        COUNT(DISTINCT CASE WHEN r.is_filtered = true THEN r.id END) as filtered_reviews,
        MAX(GREATEST(qc.updated_at, r.created_at)) as last_activity,
        b.created_at
      FROM businesses b
      LEFT JOIN business_types bt ON b.business_type_id = bt.id
      LEFT JOIN qr_codes qc ON b.id = qc.business_id
      LEFT JOIN reviews r ON b.id = r.business_id
      WHERE b.id = $1
      GROUP BY b.id, b.name, bt.name, b.address, b.email, b.phone, b.created_at
    `;

    const customer = await db.queryOne<CustomerDetailedAnalytics>(customerQuery, [customerId]);

    if (!customer) {
      return res.status(404).json({
        success: false,
        error: 'Customer not found',
      });
    }

    // Get QR codes for this customer
    const qrCodesQuery = `
      SELECT 
        id,
        code,
        scan_count,
        created_at,
        is_active,
        target_url
      FROM qr_codes
      WHERE business_id = $1
      ORDER BY created_at DESC
    `;

    const qrCodes = await db.query(qrCodesQuery, [customerId]);

    // Get recent scan activity (last 30 days by default)
    const scanDateFrom = date_from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const scanDateTo = date_to || new Date().toISOString();

    const recentScansQuery = `
      SELECT 
        DATE(qcs.scanned_at) as date,
        COUNT(*) as scan_count
      FROM qr_code_scans qcs
      JOIN qr_codes qc ON qcs.qr_code_id = qc.id
      WHERE qc.business_id = $1
        AND qcs.scanned_at >= $2
        AND qcs.scanned_at <= $3
      GROUP BY DATE(qcs.scanned_at)
      ORDER BY date DESC
      LIMIT 30
    `;

    const recentScans = await db.query(recentScansQuery, [customerId, scanDateFrom, scanDateTo]);

    // Get review trends
    const reviewTrendsQuery = `
      SELECT 
        DATE(r.created_at) as date,
        COUNT(CASE WHEN r.rating >= 4 THEN 1 END) as positive_reviews,
        COUNT(CASE WHEN r.rating < 4 THEN 1 END) as negative_reviews
      FROM reviews r
      WHERE r.business_id = $1
        AND r.created_at >= $2
        AND r.created_at <= $3
      GROUP BY DATE(r.created_at)
      ORDER BY date DESC
      LIMIT 30
    `;

    const reviewTrends = await db.query(reviewTrendsQuery, [customerId, scanDateFrom, scanDateTo]);

    // Combine all data
    const detailedAnalytics: CustomerDetailedAnalytics = {
      ...customer,
      qr_codes: qrCodes,
      recent_scans: recentScans,
      review_trends: reviewTrends,
    };

    return res.status(200).json({
      success: true,
      data: detailedAnalytics,
    });

  } catch (error) {
    console.error('Customer detail analytics API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

export default withAuth([UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ANALYST])(handler);