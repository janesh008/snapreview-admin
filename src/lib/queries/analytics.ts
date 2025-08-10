import { db } from '../db';
import { DatabaseUtils, PaginatedResult } from '../database-utils';
import { 
  DashboardStats, 
  TrendData, 
  CustomerAnalytics, 
  SystemMetric 
} from '../../types/database';
import { 
  CustomerFiltersRequest, 
  CustomerAnalyticsRequest, 
  DashboardStatsRequest 
} from '../validation';

export class AnalyticsQueries {
  // Get dashboard statistics
  static async getDashboardStats(filters?: DashboardStatsRequest): Promise<DashboardStats> {
    const dateFilter = filters?.date_from && filters?.date_to 
      ? `AND created_at BETWEEN '${filters.date_from}' AND '${filters.date_to}'`
      : '';

    // Get basic stats
    const statsQuery = `
      SELECT 
        (SELECT COUNT(*) FROM businesses WHERE is_active = true ${dateFilter}) as total_customers,
        (SELECT COUNT(*) FROM qr_codes ${dateFilter}) as total_qr_codes,
        (SELECT COUNT(*) FROM qr_codes WHERE is_active = true ${dateFilter}) as active_qr_codes,
        (SELECT COALESCE(SUM(positive_reviews), 0) FROM customer_reviews ${dateFilter}) as total_positive_reviews
    `;

    const stats = await db.queryOne<{
      total_customers: string;
      total_qr_codes: string;
      active_qr_codes: string;
      total_positive_reviews: string;
    }>(statsQuery);

    let weeklyTrends: TrendData[] = [];
    let monthlyTrends: TrendData[] = [];

    if (filters?.include_trends !== false) {
      // Get weekly trends (last 7 days)
      const weeklyTrendsQuery = `
        SELECT 
          DATE(date_trunc('day', generate_series(
            CURRENT_DATE - INTERVAL '6 days',
            CURRENT_DATE,
            '1 day'::interval
          ))) as date,
          COALESCE(qr_scans.scans, 0) as qr_scans,
          COALESCE(reviews.reviews, 0) as reviews,
          COALESCE(customers.new_customers, 0) as new_customers
        FROM generate_series(
          CURRENT_DATE - INTERVAL '6 days',
          CURRENT_DATE,
          '1 day'::interval
        ) AS date_series(date)
        LEFT JOIN (
          SELECT 
            DATE(scanned_at) as scan_date,
            COUNT(*) as scans
          FROM qr_code_scans
          WHERE scanned_at >= CURRENT_DATE - INTERVAL '6 days'
          GROUP BY DATE(scanned_at)
        ) qr_scans ON DATE(date_series.date) = qr_scans.scan_date
        LEFT JOIN (
          SELECT 
            DATE(created_at) as review_date,
            COUNT(*) as reviews
          FROM customer_reviews
          WHERE created_at >= CURRENT_DATE - INTERVAL '6 days'
          GROUP BY DATE(created_at)
        ) reviews ON DATE(date_series.date) = reviews.review_date
        LEFT JOIN (
          SELECT 
            DATE(created_at) as customer_date,
            COUNT(*) as new_customers
          FROM businesses
          WHERE created_at >= CURRENT_DATE - INTERVAL '6 days'
          GROUP BY DATE(created_at)
        ) customers ON DATE(date_series.date) = customers.customer_date
        ORDER BY date
      `;

      // Get monthly trends (last 12 months)
      const monthlyTrendsQuery = `
        SELECT 
          DATE(date_trunc('month', generate_series(
            CURRENT_DATE - INTERVAL '11 months',
            CURRENT_DATE,
            '1 month'::interval
          ))) as date,
          COALESCE(qr_scans.scans, 0) as qr_scans,
          COALESCE(reviews.reviews, 0) as reviews,
          COALESCE(customers.new_customers, 0) as new_customers
        FROM generate_series(
          CURRENT_DATE - INTERVAL '11 months',
          CURRENT_DATE,
          '1 month'::interval
        ) AS date_series(date)
        LEFT JOIN (
          SELECT 
            DATE(date_trunc('month', scanned_at)) as scan_month,
            COUNT(*) as scans
          FROM qr_code_scans
          WHERE scanned_at >= CURRENT_DATE - INTERVAL '11 months'
          GROUP BY DATE(date_trunc('month', scanned_at))
        ) qr_scans ON DATE(date_trunc('month', date_series.date)) = qr_scans.scan_month
        LEFT JOIN (
          SELECT 
            DATE(date_trunc('month', created_at)) as review_month,
            COUNT(*) as reviews
          FROM customer_reviews
          WHERE created_at >= CURRENT_DATE - INTERVAL '11 months'
          GROUP BY DATE(date_trunc('month', created_at))
        ) reviews ON DATE(date_trunc('month', date_series.date)) = reviews.review_month
        LEFT JOIN (
          SELECT 
            DATE(date_trunc('month', created_at)) as customer_month,
            COUNT(*) as new_customers
          FROM businesses
          WHERE created_at >= CURRENT_DATE - INTERVAL '11 months'
          GROUP BY DATE(date_trunc('month', created_at))
        ) customers ON DATE(date_trunc('month', date_series.date)) = customers.customer_month
        ORDER BY date
      `;

      [weeklyTrends, monthlyTrends] = await Promise.all([
        db.query<TrendData>(weeklyTrendsQuery),
        db.query<TrendData>(monthlyTrendsQuery),
      ]);
    }

    return {
      total_customers: parseInt(stats?.total_customers || '0'),
      total_qr_codes: parseInt(stats?.total_qr_codes || '0'),
      active_qr_codes: parseInt(stats?.active_qr_codes || '0'),
      total_positive_reviews: parseInt(stats?.total_positive_reviews || '0'),
      weekly_trends: weeklyTrends,
      monthly_trends: monthlyTrends,
    };
  }

  // Get customer analytics with filters
  static async getCustomerAnalytics(filters: CustomerFiltersRequest): Promise<PaginatedResult<CustomerAnalytics>> {
    let baseQuery = `
      SELECT 
        b.id as customer_id,
        b.name as customer_name,
        b.type as business_type,
        b.location,
        COUNT(DISTINCT qr.id) as total_qr_codes,
        COALESCE(SUM(qr.scan_count), 0) as total_scans,
        COALESCE(SUM(cr.positive_reviews), 0) as positive_reviews,
        COALESCE(SUM(cr.negative_reviews), 0) as negative_reviews,
        COALESCE(SUM(cr.filtered_reviews), 0) as filtered_reviews,
        MAX(qrs.scanned_at) as last_activity
      FROM businesses b
      LEFT JOIN qr_codes qr ON b.id = qr.business_id
      LEFT JOIN qr_code_scans qrs ON qr.id = qrs.qr_code_id
      LEFT JOIN customer_reviews cr ON b.id = cr.business_id
      WHERE b.is_active = true
    `;

    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    // Apply filters
    if (filters.name) {
      conditions.push(`b.name ILIKE $${paramIndex++}`);
      params.push(`%${filters.name}%`);
    }

    if (filters.business_type) {
      conditions.push(`b.type = $${paramIndex++}`);
      params.push(filters.business_type);
    }

    if (filters.location) {
      conditions.push(`b.location ILIKE $${paramIndex++}`);
      params.push(`%${filters.location}%`);
    }

    if (filters.date_from) {
      conditions.push(`b.created_at >= $${paramIndex++}`);
      params.push(filters.date_from);
    }

    if (filters.date_to) {
      conditions.push(`b.created_at <= $${paramIndex++}`);
      params.push(filters.date_to);
    }

    if (conditions.length > 0) {
      baseQuery += ` AND ${conditions.join(' AND ')}`;
    }

    baseQuery += `
      GROUP BY b.id, b.name, b.type, b.location
    `;

    // Apply review count filters after grouping
    const havingConditions: string[] = [];
    
    if (filters.min_reviews !== undefined) {
      havingConditions.push(`COALESCE(SUM(cr.positive_reviews + cr.negative_reviews), 0) >= $${paramIndex++}`);
      params.push(filters.min_reviews);
    }

    if (filters.max_reviews !== undefined) {
      havingConditions.push(`COALESCE(SUM(cr.positive_reviews + cr.negative_reviews), 0) <= $${paramIndex++}`);
      params.push(filters.max_reviews);
    }

    if (havingConditions.length > 0) {
      baseQuery += ` HAVING ${havingConditions.join(' AND ')}`;
    }

    const paginationOptions = {
      page: filters.page,
      limit: filters.limit,
      sortBy: filters.sort_by || 'customer_name',
      sortOrder: filters.sort_order,
    };

    return await DatabaseUtils.executePaginatedQuery<CustomerAnalytics>(
      baseQuery,
      params,
      paginationOptions
    );
  }

  // Get specific customer analytics
  static async getCustomerAnalyticsById(request: CustomerAnalyticsRequest): Promise<CustomerAnalytics | null> {
    const dateFilter = request.date_from && request.date_to 
      ? `AND qrs.scanned_at BETWEEN '${request.date_from}' AND '${request.date_to}'`
      : '';

    const query = `
      SELECT 
        b.id as customer_id,
        b.name as customer_name,
        b.type as business_type,
        b.location,
        COUNT(DISTINCT qr.id) as total_qr_codes,
        COALESCE(SUM(qr.scan_count), 0) as total_scans,
        COALESCE(SUM(cr.positive_reviews), 0) as positive_reviews,
        COALESCE(SUM(cr.negative_reviews), 0) as negative_reviews,
        COALESCE(SUM(cr.filtered_reviews), 0) as filtered_reviews,
        MAX(qrs.scanned_at) as last_activity
      FROM businesses b
      LEFT JOIN qr_codes qr ON b.id = qr.business_id
      LEFT JOIN qr_code_scans qrs ON qr.id = qrs.qr_code_id ${dateFilter}
      LEFT JOIN customer_reviews cr ON b.id = cr.business_id
      WHERE b.id = $1 AND b.is_active = true
      GROUP BY b.id, b.name, b.type, b.location
    `;

    return await db.queryOne<CustomerAnalytics>(query, [request.customer_id]);
  }

  // Get QR code performance analytics
  static async getQRCodePerformance(limit: number = 20): Promise<Array<{
    qr_code_id: string;
    code: string;
    business_name: string;
    scan_count: number;
    unique_scans: number;
    conversion_rate: number;
    last_scan: string;
  }>> {
    const query = `
      SELECT 
        qr.id as qr_code_id,
        qr.code,
        b.name as business_name,
        qr.scan_count,
        COUNT(DISTINCT qrs.ip_address) as unique_scans,
        CASE 
          WHEN qr.scan_count > 0 THEN 
            ROUND((COUNT(DISTINCT qrs.ip_address)::numeric / qr.scan_count) * 100, 2)
          ELSE 0 
        END as conversion_rate,
        MAX(qrs.scanned_at) as last_scan
      FROM qr_codes qr
      LEFT JOIN businesses b ON qr.business_id = b.id
      LEFT JOIN qr_code_scans qrs ON qr.id = qrs.qr_code_id
      WHERE qr.is_active = true
      GROUP BY qr.id, qr.code, b.name, qr.scan_count
      ORDER BY qr.scan_count DESC
      LIMIT $1
    `;

    return await db.query(query, [limit]);
  }

  // Get scan analytics by time period
  static async getScanAnalytics(period: 'day' | 'week' | 'month' = 'day', limit: number = 30): Promise<Array<{
    period: string;
    total_scans: number;
    unique_scans: number;
    qr_codes_scanned: number;
  }>> {
    const truncFunction = period === 'day' ? 'day' : period === 'week' ? 'week' : 'month';
    const interval = period === 'day' ? `${limit} days` : period === 'week' ? `${limit} weeks` : `${limit} months`;

    const query = `
      SELECT 
        DATE(date_trunc('${truncFunction}', qrs.scanned_at)) as period,
        COUNT(*) as total_scans,
        COUNT(DISTINCT qrs.ip_address) as unique_scans,
        COUNT(DISTINCT qrs.qr_code_id) as qr_codes_scanned
      FROM qr_code_scans qrs
      WHERE qrs.scanned_at >= CURRENT_DATE - INTERVAL '${interval}'
      GROUP BY DATE(date_trunc('${truncFunction}', qrs.scanned_at))
      ORDER BY period DESC
    `;

    return await db.query(query);
  }

  // Get business type analytics
  static async getBusinessTypeAnalytics(): Promise<Array<{
    business_type: string;
    customer_count: number;
    qr_code_count: number;
    total_scans: number;
    avg_scans_per_qr: number;
  }>> {
    const query = `
      SELECT 
        COALESCE(b.type, 'Unknown') as business_type,
        COUNT(DISTINCT b.id) as customer_count,
        COUNT(DISTINCT qr.id) as qr_code_count,
        COALESCE(SUM(qr.scan_count), 0) as total_scans,
        CASE 
          WHEN COUNT(DISTINCT qr.id) > 0 THEN 
            ROUND(COALESCE(SUM(qr.scan_count), 0)::numeric / COUNT(DISTINCT qr.id), 2)
          ELSE 0 
        END as avg_scans_per_qr
      FROM businesses b
      LEFT JOIN qr_codes qr ON b.id = qr.business_id
      WHERE b.is_active = true
      GROUP BY COALESCE(b.type, 'Unknown')
      ORDER BY total_scans DESC
    `;

    return await db.query(query);
  }

  // Get location analytics
  static async getLocationAnalytics(): Promise<Array<{
    location: string;
    customer_count: number;
    qr_code_count: number;
    total_scans: number;
  }>> {
    const query = `
      SELECT 
        COALESCE(b.location, 'Unknown') as location,
        COUNT(DISTINCT b.id) as customer_count,
        COUNT(DISTINCT qr.id) as qr_code_count,
        COALESCE(SUM(qr.scan_count), 0) as total_scans
      FROM businesses b
      LEFT JOIN qr_codes qr ON b.id = qr.business_id
      WHERE b.is_active = true
      GROUP BY COALESCE(b.location, 'Unknown')
      ORDER BY total_scans DESC
    `;

    return await db.query(query);
  }

  // Store system metric
  static async storeSystemMetric(metricName: string, metricValue: number, metricDate?: string): Promise<SystemMetric> {
    const date = metricDate || new Date().toISOString().split('T')[0];
    
    const query = `
      INSERT INTO system_metrics (metric_name, metric_value, metric_date)
      VALUES ($1, $2, $3)
      ON CONFLICT (metric_name, metric_date)
      DO UPDATE SET 
        metric_value = EXCLUDED.metric_value,
        created_at = NOW()
      RETURNING *
    `;

    const result = await db.queryOne<SystemMetric>(query, [metricName, metricValue, date]);
    
    if (!result) {
      throw new Error('Failed to store system metric');
    }

    return result;
  }

  // Get system metrics
  static async getSystemMetrics(
    metricName?: string,
    startDate?: string,
    endDate?: string
  ): Promise<SystemMetric[]> {
    let query = 'SELECT * FROM system_metrics WHERE 1=1';
    const params: any[] = [];
    let paramIndex = 1;

    if (metricName) {
      query += ` AND metric_name = $${paramIndex++}`;
      params.push(metricName);
    }

    if (startDate) {
      query += ` AND metric_date >= $${paramIndex++}`;
      params.push(startDate);
    }

    if (endDate) {
      query += ` AND metric_date <= $${paramIndex++}`;
      params.push(endDate);
    }

    query += ' ORDER BY metric_date DESC, metric_name';

    return await db.query<SystemMetric>(query, params);
  }

  // Get review distribution analytics
  static async getReviewDistribution(): Promise<{
    total_reviews: number;
    positive_reviews: number;
    negative_reviews: number;
    filtered_reviews: number;
    positive_percentage: number;
    negative_percentage: number;
    filtered_percentage: number;
  }> {
    const query = `
      SELECT 
        COALESCE(SUM(positive_reviews + negative_reviews + filtered_reviews), 0) as total_reviews,
        COALESCE(SUM(positive_reviews), 0) as positive_reviews,
        COALESCE(SUM(negative_reviews), 0) as negative_reviews,
        COALESCE(SUM(filtered_reviews), 0) as filtered_reviews
      FROM customer_reviews
    `;

    const result = await db.queryOne<{
      total_reviews: string;
      positive_reviews: string;
      negative_reviews: string;
      filtered_reviews: string;
    }>(query);

    const totalReviews = parseInt(result?.total_reviews || '0');
    const positiveReviews = parseInt(result?.positive_reviews || '0');
    const negativeReviews = parseInt(result?.negative_reviews || '0');
    const filteredReviews = parseInt(result?.filtered_reviews || '0');

    return {
      total_reviews: totalReviews,
      positive_reviews: positiveReviews,
      negative_reviews: negativeReviews,
      filtered_reviews: filteredReviews,
      positive_percentage: totalReviews > 0 ? Math.round((positiveReviews / totalReviews) * 100) : 0,
      negative_percentage: totalReviews > 0 ? Math.round((negativeReviews / totalReviews) * 100) : 0,
      filtered_percentage: totalReviews > 0 ? Math.round((filteredReviews / totalReviews) * 100) : 0,
    };
  }

  // Get top performing customers
  static async getTopPerformingCustomers(limit: number = 10): Promise<Array<{
    customer_id: string;
    customer_name: string;
    business_type: string;
    total_qr_codes: number;
    total_scans: number;
    positive_reviews: number;
    engagement_score: number;
  }>> {
    const query = `
      SELECT 
        b.id as customer_id,
        b.name as customer_name,
        COALESCE(b.type, 'Unknown') as business_type,
        COUNT(DISTINCT qr.id) as total_qr_codes,
        COALESCE(SUM(qr.scan_count), 0) as total_scans,
        COALESCE(SUM(cr.positive_reviews), 0) as positive_reviews,
        -- Engagement score: weighted combination of scans and reviews
        ROUND(
          (COALESCE(SUM(qr.scan_count), 0) * 0.7 + COALESCE(SUM(cr.positive_reviews), 0) * 0.3)::numeric,
          2
        ) as engagement_score
      FROM businesses b
      LEFT JOIN qr_codes qr ON b.id = qr.business_id
      LEFT JOIN customer_reviews cr ON b.id = cr.business_id
      WHERE b.is_active = true
      GROUP BY b.id, b.name, b.type
      HAVING COUNT(DISTINCT qr.id) > 0
      ORDER BY engagement_score DESC
      LIMIT $1
    `;

    return await db.query(query, [limit]);
  }

  // Calculate daily metrics (for scheduled jobs)
  static async calculateDailyMetrics(date?: string): Promise<void> {
    const targetDate = date || new Date().toISOString().split('T')[0];

    const metrics = [
      {
        name: 'daily_qr_scans',
        query: `SELECT COUNT(*) as value FROM qr_code_scans WHERE DATE(scanned_at) = $1`,
      },
      {
        name: 'daily_new_customers',
        query: `SELECT COUNT(*) as value FROM businesses WHERE DATE(created_at) = $1`,
      },
      {
        name: 'daily_new_qr_codes',
        query: `SELECT COUNT(*) as value FROM qr_codes WHERE DATE(created_at) = $1`,
      },
      {
        name: 'daily_positive_reviews',
        query: `SELECT COALESCE(SUM(positive_reviews), 0) as value FROM customer_reviews WHERE DATE(created_at) = $1`,
      },
    ];

    for (const metric of metrics) {
      const result = await db.queryOne<{ value: string }>(metric.query, [targetDate]);
      const value = parseInt(result?.value || '0');
      await this.storeSystemMetric(metric.name, value, targetDate);
    }
  }
}