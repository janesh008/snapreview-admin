import { NextApiRequest, NextApiResponse } from 'next';
import { EndpointMiddleware } from '../../../lib/middleware';
import { validateRequest, exportRequestSchema } from '../../../lib/validation';
import { db } from '../../../lib/db';
import { ApiResponse } from '../../../types/database';

interface ExportResponse {
  filename: string;
  download_url: string;
  size: number;
  rows_exported: number;
}

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const { type, filters, columns, filename } = validateRequest(exportRequestSchema, req.body);

    if (type === 'customers') {
      return await exportCustomersCSV(req, res, filters, columns, filename);
    } else if (type === 'qr_codes') {
      return await exportQRCodesCSV(req, res, filters, columns, filename);
    } else if (type === 'analytics') {
      return await exportAnalyticsCSV(req, res, filters, columns, filename);
    } else {
      return res.status(400).json({
        success: false,
        error: 'Invalid export type',
        message: 'Export type must be one of: customers, qr_codes, analytics',
      });
    }

  } catch (error) {
    console.error('CSV export API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

async function exportCustomersCSV(
  req: NextApiRequest & { user: any },
  res: NextApiResponse,
  filters: any = {},
  columns?: string[],
  filename?: string
) {
  // Build the query with filters
  let whereClause = 'WHERE 1=1';
  const queryParams: any[] = [];
  let paramIndex = 1;

  if (filters.name) {
    whereClause += ` AND b.name ILIKE $${paramIndex}`;
    queryParams.push(`%${filters.name}%`);
    paramIndex++;
  }

  if (filters.business_type) {
    whereClause += ` AND bt.name ILIKE $${paramIndex}`;
    queryParams.push(`%${filters.business_type}%`);
    paramIndex++;
  }

  if (filters.location) {
    whereClause += ` AND b.address ILIKE $${paramIndex}`;
    queryParams.push(`%${filters.location}%`);
    paramIndex++;
  }

  if (filters.date_from) {
    whereClause += ` AND b.created_at >= $${paramIndex}`;
    queryParams.push(filters.date_from);
    paramIndex++;
  }

  if (filters.date_to) {
    whereClause += ` AND b.created_at <= $${paramIndex}`;
    queryParams.push(filters.date_to);
    paramIndex++;
  }

  // Define available columns
  const availableColumns = {
    id: 'b.id',
    name: 'b.name',
    business_type: 'COALESCE(bt.name, \'Unknown\')',
    location: 'COALESCE(b.address, \'Unknown\')',
    email: 'COALESCE(b.email, \'\')',
    phone: 'COALESCE(b.phone, \'\')',
    total_qr_codes: 'COALESCE(qr_stats.total_qr_codes, 0)',
    active_qr_codes: 'COALESCE(qr_stats.active_qr_codes, 0)',
    total_scans: 'COALESCE(qr_stats.total_scans, 0)',
    positive_reviews: 'COALESCE(review_stats.positive_reviews, 0)',
    negative_reviews: 'COALESCE(review_stats.negative_reviews, 0)',
    total_reviews: 'COALESCE(review_stats.total_reviews, 0)',
    created_at: 'b.created_at',
    updated_at: 'b.updated_at',
  };

  // Use specified columns or all available columns
  const selectedColumns = columns && columns.length > 0 
    ? columns.filter(col => col in availableColumns)
    : Object.keys(availableColumns);

  const selectClause = selectedColumns.map(col => `${availableColumns[col as keyof typeof availableColumns]} as ${col}`).join(', ');

  const query = `
    SELECT ${selectClause}
    FROM businesses b
    LEFT JOIN business_types bt ON b.business_type_id = bt.id
    LEFT JOIN (
      SELECT 
        business_id,
        COUNT(*) as total_qr_codes,
        COUNT(CASE WHEN is_active = true THEN 1 END) as active_qr_codes,
        SUM(scan_count) as total_scans
      FROM qr_codes
      GROUP BY business_id
    ) qr_stats ON b.id = qr_stats.business_id
    LEFT JOIN (
      SELECT 
        business_id,
        COUNT(*) as total_reviews,
        COUNT(CASE WHEN rating >= 4 THEN 1 END) as positive_reviews,
        COUNT(CASE WHEN rating < 4 THEN 1 END) as negative_reviews
      FROM reviews
      GROUP BY business_id
    ) review_stats ON b.id = review_stats.business_id
    ${whereClause}
    ORDER BY b.created_at DESC
  `;

  const customers = await db.query(query, queryParams);

  // Generate CSV content
  const csvHeaders = selectedColumns.map(col => col.replace(/_/g, ' ').toUpperCase()).join(',');
  const csvRows = customers.map(customer => 
    selectedColumns.map(col => {
      const value = customer[col];
      // Escape commas and quotes in CSV
      if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
        return `"${value.replace(/"/g, '""')}"`;
      }
      return value || '';
    }).join(',')
  ).join('\n');

  const csvContent = `${csvHeaders}\n${csvRows}`;
  const exportFilename = filename || `customers_export_${new Date().toISOString().split('T')[0]}.csv`;

  // Set response headers for file download
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
  res.setHeader('Content-Length', Buffer.byteLength(csvContent, 'utf8'));

  return res.status(200).send(csvContent);
}

async function exportQRCodesCSV(
  req: NextApiRequest & { user: any },
  res: NextApiResponse,
  filters: any = {},
  columns?: string[],
  filename?: string
) {
  // Build the query with filters
  let whereClause = 'WHERE 1=1';
  const queryParams: any[] = [];
  let paramIndex = 1;

  if (filters.code) {
    whereClause += ` AND qc.code ILIKE $${paramIndex}`;
    queryParams.push(`%${filters.code}%`);
    paramIndex++;
  }

  if (filters.business_name) {
    whereClause += ` AND b.name ILIKE $${paramIndex}`;
    queryParams.push(`%${filters.business_name}%`);
    paramIndex++;
  }

  if (filters.is_active !== undefined) {
    whereClause += ` AND qc.is_active = $${paramIndex}`;
    queryParams.push(filters.is_active);
    paramIndex++;
  }

  if (filters.created_from) {
    whereClause += ` AND qc.created_at >= $${paramIndex}`;
    queryParams.push(filters.created_from);
    paramIndex++;
  }

  if (filters.created_to) {
    whereClause += ` AND qc.created_at <= $${paramIndex}`;
    queryParams.push(filters.created_to);
    paramIndex++;
  }

  if (filters.min_scans !== undefined) {
    whereClause += ` AND qc.scan_count >= $${paramIndex}`;
    queryParams.push(filters.min_scans);
    paramIndex++;
  }

  if (filters.max_scans !== undefined) {
    whereClause += ` AND qc.scan_count <= $${paramIndex}`;
    queryParams.push(filters.max_scans);
    paramIndex++;
  }

  // Define available columns
  const availableColumns = {
    id: 'qc.id',
    code: 'qc.code',
    business_name: 'b.name',
    business_type: 'COALESCE(bt.name, \'Unknown\')',
    target_url: 'qc.target_url',
    full_url: 'qc.full_url',
    is_active: 'qc.is_active',
    scan_count: 'qc.scan_count',
    created_by: 'COALESCE(u.name, \'System\')',
    created_at: 'qc.created_at',
    updated_at: 'qc.updated_at',
  };

  // Use specified columns or all available columns
  const selectedColumns = columns && columns.length > 0 
    ? columns.filter(col => col in availableColumns)
    : Object.keys(availableColumns);

  const selectClause = selectedColumns.map(col => `${availableColumns[col as keyof typeof availableColumns]} as ${col}`).join(', ');

  const query = `
    SELECT ${selectClause}
    FROM qr_codes qc
    LEFT JOIN businesses b ON qc.business_id = b.id
    LEFT JOIN business_types bt ON b.business_type_id = bt.id
    LEFT JOIN users u ON qc.created_by = u.id
    ${whereClause}
    ORDER BY qc.created_at DESC
  `;

  const qrCodes = await db.query(query, queryParams);

  // Generate CSV content
  const csvHeaders = selectedColumns.map(col => col.replace(/_/g, ' ').toUpperCase()).join(',');
  const csvRows = qrCodes.map(qr => 
    selectedColumns.map(col => {
      const value = qr[col];
      // Escape commas and quotes in CSV
      if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
        return `"${value.replace(/"/g, '""')}"`;
      }
      return value || '';
    }).join(',')
  ).join('\n');

  const csvContent = `${csvHeaders}\n${csvRows}`;
  const exportFilename = filename || `qr_codes_export_${new Date().toISOString().split('T')[0]}.csv`;

  // Set response headers for file download
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
  res.setHeader('Content-Length', Buffer.byteLength(csvContent, 'utf8'));

  return res.status(200).send(csvContent);
}

async function exportAnalyticsCSV(
  req: NextApiRequest & { user: any },
  res: NextApiResponse,
  filters: any = {},
  columns?: string[],
  filename?: string
) {
  // Set default date range (last 30 days)
  const dateFrom = filters.date_from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const dateTo = filters.date_to || new Date().toISOString();

  // Get comprehensive analytics data
  const query = `
    SELECT 
      b.id as customer_id,
      b.name as customer_name,
      COALESCE(bt.name, 'Unknown') as business_type,
      COALESCE(b.address, 'Unknown') as location,
      COALESCE(qr_stats.total_qr_codes, 0) as total_qr_codes,
      COALESCE(qr_stats.active_qr_codes, 0) as active_qr_codes,
      COALESCE(scan_stats.total_scans, 0) as total_scans,
      COALESCE(scan_stats.scans_in_period, 0) as scans_in_period,
      COALESCE(review_stats.total_reviews, 0) as total_reviews,
      COALESCE(review_stats.positive_reviews, 0) as positive_reviews,
      COALESCE(review_stats.negative_reviews, 0) as negative_reviews,
      COALESCE(review_stats.reviews_in_period, 0) as reviews_in_period,
      CASE 
        WHEN scan_stats.total_scans > 100 THEN 'High'
        WHEN scan_stats.total_scans BETWEEN 10 AND 100 THEN 'Medium'
        WHEN scan_stats.total_scans BETWEEN 1 AND 9 THEN 'Low'
        ELSE 'None'
      END as engagement_level,
      b.created_at as customer_since,
      COALESCE(scan_stats.last_scan_date, 'Never') as last_activity
    FROM businesses b
    LEFT JOIN business_types bt ON b.business_type_id = bt.id
    LEFT JOIN (
      SELECT 
        business_id,
        COUNT(*) as total_qr_codes,
        COUNT(CASE WHEN is_active = true THEN 1 END) as active_qr_codes
      FROM qr_codes
      GROUP BY business_id
    ) qr_stats ON b.id = qr_stats.business_id
    LEFT JOIN (
      SELECT 
        qc.business_id,
        SUM(qc.scan_count) as total_scans,
        COUNT(qcs.id) as scans_in_period,
        MAX(qcs.scanned_at) as last_scan_date
      FROM qr_codes qc
      LEFT JOIN qr_code_scans qcs ON qc.id = qcs.qr_code_id 
        AND qcs.scanned_at >= $1 AND qcs.scanned_at <= $2
      GROUP BY qc.business_id
    ) scan_stats ON b.id = scan_stats.business_id
    LEFT JOIN (
      SELECT 
        business_id,
        COUNT(*) as total_reviews,
        COUNT(CASE WHEN rating >= 4 THEN 1 END) as positive_reviews,
        COUNT(CASE WHEN rating < 4 THEN 1 END) as negative_reviews,
        COUNT(CASE WHEN created_at >= $1 AND created_at <= $2 THEN 1 END) as reviews_in_period
      FROM reviews
      GROUP BY business_id
    ) review_stats ON b.id = review_stats.business_id
    ORDER BY b.name ASC
  `;

  const analytics = await db.query(query, [dateFrom, dateTo]);

  // Define available columns
  const availableColumns = [
    'customer_id', 'customer_name', 'business_type', 'location',
    'total_qr_codes', 'active_qr_codes', 'total_scans', 'scans_in_period',
    'total_reviews', 'positive_reviews', 'negative_reviews', 'reviews_in_period',
    'engagement_level', 'customer_since', 'last_activity'
  ];

  // Use specified columns or all available columns
  const selectedColumns = columns && columns.length > 0 
    ? columns.filter(col => availableColumns.includes(col))
    : availableColumns;

  // Generate CSV content
  const csvHeaders = selectedColumns.map(col => col.replace(/_/g, ' ').toUpperCase()).join(',');
  const csvRows = analytics.map(row => 
    selectedColumns.map(col => {
      const value = row[col];
      // Escape commas and quotes in CSV
      if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
        return `"${value.replace(/"/g, '""')}"`;
      }
      return value || '';
    }).join(',')
  ).join('\n');

  const csvContent = `${csvHeaders}\n${csvRows}`;
  const exportFilename = filename || `analytics_export_${new Date().toISOString().split('T')[0]}.csv`;

  // Set response headers for file download
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
  res.setHeader('Content-Length', Buffer.byteLength(csvContent, 'utf8'));

  return res.status(200).send(csvContent);
}

export default EndpointMiddleware.exportCsv(handler);