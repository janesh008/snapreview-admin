import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../../../lib/auth';
import { requireRoles } from '../../../lib/rbac';
import { rateLimit } from '../../../lib/rate-limit';
import { validateRequest } from '../../../lib/validation';
import { z } from 'zod';
import { db } from '../../../lib/db';
import { ApiErrorHandler } from '../../../lib/api-error-handler';
import { AuditLogger } from '../../../lib/audit-logger';

const qrExportSchema = z.object({
  format: z.enum(['csv', 'pdf']),
  qr_code_ids: z.array(z.string().uuid()).optional(),
  filters: z.object({
    code: z.string().optional(),
    business_name: z.string().optional(),
    is_active: z.boolean().optional(),
    created_from: z.string().optional(),
    created_to: z.string().optional(),
    min_scans: z.number().optional(),
    max_scans: z.number().optional(),
  }).optional(),
  columns: z.array(z.string()).optional(),
  filename: z.string().optional(),
});

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({
      success: false,
      error: 'Method not allowed',
      message: `Method ${req.method} not allowed`,
    });
  }

  try {
    const { format, qr_code_ids, filters, columns, filename } = validateRequest(qrExportSchema, req.body);

    if (format === 'csv') {
      return await exportQRCodesCSV(req, res, qr_code_ids, filters, columns, filename);
    } else {
      return await exportQRCodesPDF(req, res, qr_code_ids, filters, columns, filename);
    }

  } catch (error) {
    return await ApiErrorHandler.sendError(res, error, req, (req as any).user?.id);
  }
}

async function exportQRCodesCSV(
  req: NextApiRequest,
  res: NextApiResponse,
  qrCodeIds?: string[],
  filters: any = {},
  columns?: string[],
  filename?: string
) {
  // Build the query with filters
  let whereClause = 'WHERE 1=1';
  const queryParams: any[] = [];
  let paramIndex = 1;

  // If specific QR code IDs are provided, use them
  if (qrCodeIds && qrCodeIds.length > 0) {
    const placeholders = qrCodeIds.map(() => `$${paramIndex++}`).join(', ');
    whereClause += ` AND qc.id IN (${placeholders})`;
    queryParams.push(...qrCodeIds);
  } else {
    // Apply filters
    if (filters?.code) {
      whereClause += ` AND qc.code ILIKE $${paramIndex++}`;
      queryParams.push(`%${filters.code}%`);
    }

    if (filters?.business_name) {
      whereClause += ` AND b.name ILIKE $${paramIndex++}`;
      queryParams.push(`%${filters.business_name}%`);
    }

    if (filters?.is_active !== undefined) {
      whereClause += ` AND qc.is_active = $${paramIndex++}`;
      queryParams.push(filters.is_active);
    }

    if (filters?.created_from) {
      whereClause += ` AND qc.created_at >= $${paramIndex++}`;
      queryParams.push(filters.created_from);
    }

    if (filters?.created_to) {
      whereClause += ` AND qc.created_at <= $${paramIndex++}`;
      queryParams.push(filters.created_to);
    }

    if (filters?.min_scans !== undefined) {
      whereClause += ` AND qc.scan_count >= $${paramIndex++}`;
      queryParams.push(filters.min_scans);
    }

    if (filters?.max_scans !== undefined) {
      whereClause += ` AND qc.scan_count <= $${paramIndex++}`;
      queryParams.push(filters.max_scans);
    }
  }

  // Define available columns
  const availableColumns = {
    id: 'qc.id',
    code: 'qc.code',
    business_name: 'COALESCE(b.name, \'Unknown\')',
    business_type: 'COALESCE(bt.name, \'Unknown\')',
    target_url: 'qc.target_url',
    full_url: 'qc.full_url',
    is_active: 'CASE WHEN qc.is_active THEN \'Active\' ELSE \'Inactive\' END',
    scan_count: 'qc.scan_count',
    created_by: 'COALESCE(u.name, \'System\')',
    created_at: 'qc.created_at::date',
    updated_at: 'qc.updated_at::date',
  };

  // Use specified columns or default columns
  const selectedColumns = columns && columns.length > 0 
    ? columns.filter(col => col in availableColumns)
    : ['code', 'business_name', 'target_url', 'full_url', 'is_active', 'scan_count', 'created_at'];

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

  // Log activity
  await AuditLogger.log({
    user_id: (req as any).user.id,
    action: 'export_qr_codes_csv',
    resource_type: 'qr_codes',
    details: { 
      format: 'csv',
      filters,
      qr_code_ids: qrCodeIds,
      rows_exported: qrCodes.length,
      filename: exportFilename,
    },
    ip_address: req.socket.remoteAddress,
    user_agent: req.headers['user-agent'],
  });

  // Set response headers for file download
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
  res.setHeader('Content-Length', Buffer.byteLength(csvContent, 'utf8'));

  return res.status(200).send(csvContent);
}

async function exportQRCodesPDF(
  req: NextApiRequest,
  res: NextApiResponse,
  qrCodeIds?: string[],
  filters: any = {},
  columns?: string[],
  filename?: string
) {
  // For PDF export, we'll create a simple text-based PDF
  // In a production environment, you might want to use a library like jsPDF or puppeteer
  
  // Build the query (same as CSV)
  let whereClause = 'WHERE 1=1';
  const queryParams: any[] = [];
  let paramIndex = 1;

  if (qrCodeIds && qrCodeIds.length > 0) {
    const placeholders = qrCodeIds.map(() => `$${paramIndex++}`).join(', ');
    whereClause += ` AND qc.id IN (${placeholders})`;
    queryParams.push(...qrCodeIds);
  } else {
    if (filters?.code) {
      whereClause += ` AND qc.code ILIKE $${paramIndex++}`;
      queryParams.push(`%${filters.code}%`);
    }

    if (filters?.business_name) {
      whereClause += ` AND b.name ILIKE $${paramIndex++}`;
      queryParams.push(`%${filters.business_name}%`);
    }

    if (filters?.is_active !== undefined) {
      whereClause += ` AND qc.is_active = $${paramIndex++}`;
      queryParams.push(filters.is_active);
    }

    if (filters?.created_from) {
      whereClause += ` AND qc.created_at >= $${paramIndex++}`;
      queryParams.push(filters.created_from);
    }

    if (filters?.created_to) {
      whereClause += ` AND qc.created_at <= $${paramIndex++}`;
      queryParams.push(filters.created_to);
    }

    if (filters?.min_scans !== undefined) {
      whereClause += ` AND qc.scan_count >= $${paramIndex++}`;
      queryParams.push(filters.min_scans);
    }

    if (filters?.max_scans !== undefined) {
      whereClause += ` AND qc.scan_count <= $${paramIndex++}`;
      queryParams.push(filters.max_scans);
    }
  }

  const query = `
    SELECT 
      qc.code,
      COALESCE(b.name, 'Unknown') as business_name,
      qc.target_url,
      qc.full_url,
      CASE WHEN qc.is_active THEN 'Active' ELSE 'Inactive' END as status,
      qc.scan_count,
      qc.created_at::date as created_date
    FROM qr_codes qc
    LEFT JOIN businesses b ON qc.business_id = b.id
    ${whereClause}
    ORDER BY qc.created_at DESC
  `;

  const qrCodes = await db.query(query, queryParams);

  // Generate simple PDF content (plain text for now)
  // In production, you would use a proper PDF library
  const pdfContent = `QR Codes Export Report
Generated: ${new Date().toLocaleString()}
Total Records: ${qrCodes.length}

${'='.repeat(80)}

${qrCodes.map((qr, index) => `
${index + 1}. QR Code: ${qr.code}
   Business: ${qr.business_name}
   Status: ${qr.status}
   Scans: ${qr.scan_count}
   Full URL: ${qr.full_url}
   Target URL: ${qr.target_url}
   Created: ${qr.created_date}
   ${'-'.repeat(60)}
`).join('')}

End of Report
`;

  const exportFilename = filename || `qr_codes_export_${new Date().toISOString().split('T')[0]}.pdf`;

  // Log activity
  await AuditLogger.log({
    user_id: (req as any).user.id,
    action: 'export_qr_codes_pdf',
    resource_type: 'qr_codes',
    details: { 
      format: 'pdf',
      filters,
      qr_code_ids: qrCodeIds,
      rows_exported: qrCodes.length,
      filename: exportFilename,
    },
    ip_address: req.socket.remoteAddress,
    user_agent: req.headers['user-agent'],
  });

  // Set response headers for file download
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
  res.setHeader('Content-Length', Buffer.byteLength(pdfContent, 'utf8'));

  return res.status(200).send(pdfContent);
}

export default rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 10, // limit each IP to 10 export requests per windowMs
})(
  withAuth(
    requireRoles([UserRole.QR_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN])(handler)
  )
);