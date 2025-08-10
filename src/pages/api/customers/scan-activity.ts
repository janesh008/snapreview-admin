import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../../../lib/auth';
import { db } from '../../../lib/db';
import { validateRequest, uuidSchema } from '../../../lib/validation';
import { ApiResponse } from '../../../types/database';
import { z } from 'zod';

const scanActivityRequestSchema = z.object({
  customer_id: uuidSchema.optional(),
  date_from: z.string().datetime().optional(),
  date_to: z.string().datetime().optional(),
  group_by: z.enum(['day', 'week', 'month']).default('day'),
  limit: z.number().int().min(1).max(365).default(30),
});

interface ScanActivityData {
  customer_id?: string;
  customer_name?: string;
  scan_activity: Array<{
    date: string;
    scan_count: number;
    unique_qr_codes_scanned: number;
    unique_visitors: number;
  }>;
  summary: {
    total_scans: number;
    avg_scans_per_day: number;
    peak_scan_date: string;
    peak_scan_count: number;
    most_active_qr_code: {
      code: string;
      scan_count: number;
    } | null;
  };
}

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse<ApiResponse<ScanActivityData>>) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    // Validate query parameters
    const params = validateRequest(scanActivityRequestSchema, req.query);

    // Set default date range if not provided
    const dateFrom = params.date_from || new Date(Date.now() - (params.limit || 30) * 24 * 60 * 60 * 1000).toISOString();
    const dateTo = params.date_to || new Date().toISOString();

    // Determine date truncation based on group_by parameter
    const dateTrunc = params.group_by === 'week' ? 'week' : 
                     params.group_by === 'month' ? 'month' : 'day';

    // Build base query conditions
    let whereConditions = ['qcs.scanned_at >= $1', 'qcs.scanned_at <= $2'];
    let queryParams: any[] = [dateFrom, dateTo];
    let paramIndex = 3;

    // Add customer filter if specified
    if (params.customer_id) {
      whereConditions.push(`qc.business_id = $${paramIndex}`);
      queryParams.push(params.customer_id);
      paramIndex++;
    }

    // Get customer name if customer_id is provided
    let customerName: string | undefined;
    if (params.customer_id) {
      const customerQuery = 'SELECT name FROM businesses WHERE id = $1';
      const customer = await db.queryOne<{ name: string }>(customerQuery, [params.customer_id]);
      customerName = customer?.name;
    }

    // Get scan activity data
    const scanActivityQuery = `
      SELECT 
        DATE_TRUNC('${dateTrunc}', qcs.scanned_at) as date,
        COUNT(*) as scan_count,
        COUNT(DISTINCT qcs.qr_code_id) as unique_qr_codes_scanned,
        COUNT(DISTINCT qcs.ip_address) as unique_visitors
      FROM qr_code_scans qcs
      JOIN qr_codes qc ON qcs.qr_code_id = qc.id
      WHERE ${whereConditions.join(' AND ')}
      GROUP BY DATE_TRUNC('${dateTrunc}', qcs.scanned_at)
      ORDER BY date DESC
      LIMIT $${paramIndex}
    `;

    queryParams.push(params.limit);
    const scanActivity = await db.query(scanActivityQuery, queryParams);

    // Get summary statistics
    const summaryQuery = `
      SELECT 
        COUNT(*) as total_scans,
        ROUND(COUNT(*) / GREATEST(DATE_PART('day', $2::timestamp - $1::timestamp), 1), 2) as avg_scans_per_day
      FROM qr_code_scans qcs
      JOIN qr_codes qc ON qcs.qr_code_id = qc.id
      WHERE ${whereConditions.join(' AND ')}
    `;

    const summary = await db.queryOne(summaryQuery, queryParams.slice(0, -1)); // Remove limit parameter

    // Get peak scan date
    const peakScanQuery = `
      SELECT 
        DATE(qcs.scanned_at) as peak_scan_date,
        COUNT(*) as peak_scan_count
      FROM qr_code_scans qcs
      JOIN qr_codes qc ON qcs.qr_code_id = qc.id
      WHERE ${whereConditions.join(' AND ')}
      GROUP BY DATE(qcs.scanned_at)
      ORDER BY peak_scan_count DESC
      LIMIT 1
    `;

    const peakScan = await db.queryOne(peakScanQuery, queryParams.slice(0, -1));

    // Get most active QR code
    const mostActiveQRQuery = `
      SELECT 
        qc.code,
        COUNT(*) as scan_count
      FROM qr_code_scans qcs
      JOIN qr_codes qc ON qcs.qr_code_id = qc.id
      WHERE ${whereConditions.join(' AND ')}
      GROUP BY qc.id, qc.code
      ORDER BY scan_count DESC
      LIMIT 1
    `;

    const mostActiveQR = await db.queryOne(mostActiveQRQuery, queryParams.slice(0, -1));

    // Prepare response data
    const responseData: ScanActivityData = {
      customer_id: params.customer_id,
      customer_name: customerName,
      scan_activity: scanActivity.map(row => ({
        date: row.date,
        scan_count: parseInt(row.scan_count),
        unique_qr_codes_scanned: parseInt(row.unique_qr_codes_scanned),
        unique_visitors: parseInt(row.unique_visitors),
      })),
      summary: {
        total_scans: parseInt(summary?.total_scans || '0'),
        avg_scans_per_day: parseFloat(summary?.avg_scans_per_day || '0'),
        peak_scan_date: peakScan?.peak_scan_date || '',
        peak_scan_count: parseInt(peakScan?.peak_scan_count || '0'),
        most_active_qr_code: mostActiveQR ? {
          code: mostActiveQR.code,
          scan_count: parseInt(mostActiveQR.scan_count),
        } : null,
      },
    };

    return res.status(200).json({
      success: true,
      data: responseData,
    });

  } catch (error) {
    console.error('Scan activity API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

export default withAuth([UserRole.SUPER_ADMIN, UserRole.ADMIN, UserRole.ANALYST])(handler);