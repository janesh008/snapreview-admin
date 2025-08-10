import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../../../lib/auth';
import { db } from '../../../lib/db';
import { validateRequest, customerAnalyticsRequestSchema } from '../../../lib/validation';
import { ApiResponse } from '../../../types/database';

interface CustomerAnalyticsData {
  overview: {
    total_customers: number;
    active_customers: number; // customers with QR scans in last 30 days
    new_customers_this_month: number;
    avg_qr_codes_per_customer: number;
    avg_scans_per_customer: number;
  };
  business_type_distribution: Array<{
    business_type: string;
    customer_count: number;
    percentage: number;
  }>;
  location_distribution: Array<{
    location: string;
    customer_count: number;
    percentage: number;
  }>;
  review_distribution: {
    customers_with_positive_reviews: number;
    customers_with_negative_reviews: number;
    customers_with_no_reviews: number;
    avg_positive_reviews_per_customer: number;
    avg_negative_reviews_per_customer: number;
  };
  engagement_metrics: {
    high_engagement: number; // >100 scans
    medium_engagement: number; // 10-100 scans
    low_engagement: number; // 1-9 scans
    no_engagement: number; // 0 scans
  };
  trends: Array<{
    date: string;
    new_customers: number;
    total_scans: number;
    total_reviews: number;
  }>;
}

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse<ApiResponse<CustomerAnalyticsData>>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    // Validate query parameters
    const { date_from, date_to } = validateRequest(customerAnalyticsRequestSchema.partial(), req.query);

    // Set default date range (last 30 days)
    const dateFrom = date_from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const dateTo = date_to || new Date().toISOString();

    // Get overview statistics
    const overviewQuery = `
      SELECT 
        COUNT(DISTINCT b.id) as total_customers,
        COUNT(DISTINCT CASE 
          WHEN EXISTS(
            SELECT 1 FROM qr_codes qc 
            JOIN qr_code_scans qcs ON qc.id = qcs.qr_code_id 
            WHERE qc.business_id = b.id 
            AND qcs.scanned_at >= NOW() - INTERVAL '30 days'
          ) THEN b.id 
        END) as active_customers,
        COUNT(DISTINCT CASE 
          WHEN b.created_at >= DATE_TRUNC('month', NOW()) THEN b.id 
        END) as new_customers_this_month,
        ROUND(AVG(qr_count.qr_codes), 2) as avg_qr_codes_per_customer,
        ROUND(AVG(scan_count.total_scans), 2) as avg_scans_per_customer
      FROM businesses b
      LEFT JOIN (
        SELECT business_id, COUNT(*) as qr_codes
        FROM qr_codes
        GROUP BY business_id
      ) qr_count ON b.id = qr_count.business_id
      LEFT JOIN (
        SELECT qc.business_id, SUM(qc.scan_count) as total_scans
        FROM qr_codes qc
        GROUP BY qc.business_id
      ) scan_count ON b.id = scan_count.business_id
    `;

    const overview = await db.queryOne(overviewQuery);

    // Get business type distribution
    const businessTypeQuery = `
      SELECT 
        COALESCE(bt.name, 'Unknown') as business_type,
        COUNT(*) as customer_count,
        ROUND((COUNT(*) * 100.0 / (SELECT COUNT(*) FROM businesses)), 2) as percentage
      FROM businesses b
      LEFT JOIN business_types bt ON b.business_type_id = bt.id
      GROUP BY bt.name
      ORDER BY customer_count DESC
    `;

    const businessTypeDistribution = await db.query(businessTypeQuery);

    // Get location distribution (top 10 locations)
    const locationQuery = `
      SELECT 
        COALESCE(
          CASE 
            WHEN b.address IS NOT NULL AND LENGTH(TRIM(b.address)) > 0 
            THEN SPLIT_PART(b.address, ',', -1) -- Get last part (usually city/state)
            ELSE 'Unknown'
          END, 
          'Unknown'
        ) as location,
        COUNT(*) as customer_count,
        ROUND((COUNT(*) * 100.0 / (SELECT COUNT(*) FROM businesses)), 2) as percentage
      FROM businesses b
      GROUP BY location
      ORDER BY customer_count DESC
      LIMIT 10
    `;

    const locationDistribution = await db.query(locationQuery);

    // Get review distribution
    const reviewDistributionQuery = `
      SELECT 
        COUNT(DISTINCT CASE WHEN positive_reviews > 0 THEN b.id END) as customers_with_positive_reviews,
        COUNT(DISTINCT CASE WHEN negative_reviews > 0 THEN b.id END) as customers_with_negative_reviews,
        COUNT(DISTINCT CASE WHEN total_reviews = 0 THEN b.id END) as customers_with_no_reviews,
        ROUND(AVG(CASE WHEN positive_reviews > 0 THEN positive_reviews END), 2) as avg_positive_reviews_per_customer,
        ROUND(AVG(CASE WHEN negative_reviews > 0 THEN negative_reviews END), 2) as avg_negative_reviews_per_customer
      FROM businesses b
      LEFT JOIN (
        SELECT 
          business_id,
          COUNT(*) as total_reviews,
          COUNT(CASE WHEN rating >= 4 THEN 1 END) as positive_reviews,
          COUNT(CASE WHEN rating < 4 THEN 1 END) as negative_reviews
        FROM reviews
        GROUP BY business_id
      ) r ON b.id = r.business_id
    `;

    const reviewDistribution = await db.queryOne(reviewDistributionQuery);

    // Get engagement metrics based on scan counts
    const engagementQuery = `
      SELECT 
        COUNT(CASE WHEN total_scans > 100 THEN 1 END) as high_engagement,
        COUNT(CASE WHEN total_scans BETWEEN 10 AND 100 THEN 1 END) as medium_engagement,
        COUNT(CASE WHEN total_scans BETWEEN 1 AND 9 THEN 1 END) as low_engagement,
        COUNT(CASE WHEN total_scans = 0 OR total_scans IS NULL THEN 1 END) as no_engagement
      FROM businesses b
      LEFT JOIN (
        SELECT business_id, SUM(scan_count) as total_scans
        FROM qr_codes
        GROUP BY business_id
      ) sc ON b.id = sc.business_id
    `;

    const engagementMetrics = await db.queryOne(engagementQuery);

    // Get trends data for the specified date range
    const trendsQuery = `
      SELECT 
        DATE(date_series) as date,
        COALESCE(new_customers, 0) as new_customers,
        COALESCE(total_scans, 0) as total_scans,
        COALESCE(total_reviews, 0) as total_reviews
      FROM generate_series($1::date, $2::date, '1 day'::interval) as date_series
      LEFT JOIN (
        SELECT 
          DATE(b.created_at) as date,
          COUNT(*) as new_customers
        FROM businesses b
        WHERE b.created_at >= $1 AND b.created_at <= $2
        GROUP BY DATE(b.created_at)
      ) customers ON DATE(date_series) = customers.date
      LEFT JOIN (
        SELECT 
          DATE(qcs.scanned_at) as date,
          COUNT(*) as total_scans
        FROM qr_code_scans qcs
        WHERE qcs.scanned_at >= $1 AND qcs.scanned_at <= $2
        GROUP BY DATE(qcs.scanned_at)
      ) scans ON DATE(date_series) = scans.date
      LEFT JOIN (
        SELECT 
          DATE(r.created_at) as date,
          COUNT(*) as total_reviews
        FROM reviews r
        WHERE r.created_at >= $1 AND r.created_at <= $2
        GROUP BY DATE(r.created_at)
      ) reviews ON DATE(date_series) = reviews.date
      ORDER BY date DESC
    `;

    const trends = await db.query(trendsQuery, [dateFrom, dateTo]);

    // Combine all analytics data
    const analyticsData: CustomerAnalyticsData = {
      overview: overview || {
        total_customers: 0,
        active_customers: 0,
        new_customers_this_month: 0,
        avg_qr_codes_per_customer: 0,
        avg_scans_per_customer: 0,
      },
      business_type_distribution: businessTypeDistribution || [],
      location_distribution: locationDistribution || [],
      review_distribution: reviewDistribution || {
        customers_with_positive_reviews: 0,
        customers_with_negative_reviews: 0,
        customers_with_no_reviews: 0,
        avg_positive_reviews_per_customer: 0,
        avg_negative_reviews_per_customer: 0,
      },
      engagement_metrics: engagementMetrics || {
        high_engagement: 0,
        medium_engagement: 0,
        low_engagement: 0,
        no_engagement: 0,
      },
      trends: trends || [],
    };

    return res.status(200).json({
      success: true,
      data: analyticsData,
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