import { NextApiRequest, NextApiResponse } from 'next';
import { EndpointMiddleware } from '../../../lib/middleware';
import { validateRequest, exportRequestSchema } from '../../../lib/validation';
import { db } from '../../../lib/db';
import { ApiResponse } from '../../../types/database';
import jsPDF from 'jspdf';

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const { type, filters, columns, filename } = validateRequest(exportRequestSchema, req.body);

    if (type === 'customers') {
      return await exportCustomersPDF(req, res, filters, columns, filename);
    } else if (type === 'qr_codes') {
      return await exportQRCodesPDF(req, res, filters, columns, filename);
    } else if (type === 'analytics') {
      return await exportAnalyticsPDF(req, res, filters, columns, filename);
    } else {
      return res.status(400).json({
        success: false,
        error: 'Invalid export type',
        message: 'Export type must be one of: customers, qr_codes, analytics',
      });
    }

  } catch (error) {
    console.error('PDF export API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

async function exportCustomersPDF(
  req: NextApiRequest & { user: any },
  res: NextApiResponse,
  filters: any = {},
  columns?: string[],
  filename?: string
) {
  // Build the query with filters (same as CSV export)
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

  const query = `
    SELECT 
      b.id,
      b.name,
      COALESCE(bt.name, 'Unknown') as business_type,
      COALESCE(b.address, 'Unknown') as location,
      COALESCE(b.email, '') as email,
      COALESCE(b.phone, '') as phone,
      COALESCE(qr_stats.total_qr_codes, 0) as total_qr_codes,
      COALESCE(qr_stats.active_qr_codes, 0) as active_qr_codes,
      COALESCE(qr_stats.total_scans, 0) as total_scans,
      COALESCE(review_stats.positive_reviews, 0) as positive_reviews,
      COALESCE(review_stats.negative_reviews, 0) as negative_reviews,
      COALESCE(review_stats.total_reviews, 0) as total_reviews,
      b.created_at,
      b.updated_at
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
    LIMIT 1000
  `;

  const customers = await db.query(query, queryParams);

  // Create PDF
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  const margin = 20;
  let yPosition = margin;

  // Add title
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('Customer Export Report', margin, yPosition);
  yPosition += 10;

  // Add export info
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated on: ${new Date().toLocaleString()}`, margin, yPosition);
  yPosition += 5;
  doc.text(`Total customers: ${customers.length}`, margin, yPosition);
  yPosition += 10;

  // Add filters info if any
  if (Object.keys(filters).length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.text('Applied Filters:', margin, yPosition);
    yPosition += 5;
    doc.setFont('helvetica', 'normal');
    
    Object.entries(filters).forEach(([key, value]) => {
      if (value) {
        doc.text(`${key.replace(/_/g, ' ')}: ${value}`, margin + 5, yPosition);
        yPosition += 4;
      }
    });
    yPosition += 5;
  }

  // Add table headers
  const headers = ['Name', 'Type', 'Location', 'QR Codes', 'Scans', 'Reviews'];
  const colWidth = (pageWidth - 2 * margin) / headers.length;
  
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  headers.forEach((header, index) => {
    doc.text(header, margin + index * colWidth, yPosition);
  });
  yPosition += 5;

  // Add line under headers
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 5;

  // Add customer data
  doc.setFont('helvetica', 'normal');
  customers.forEach((customer, index) => {
    if (yPosition > pageHeight - 30) {
      doc.addPage();
      yPosition = margin;
    }

    const rowData = [
      customer.name?.substring(0, 15) || 'N/A',
      customer.business_type?.substring(0, 10) || 'Unknown',
      customer.location?.substring(0, 15) || 'Unknown',
      customer.total_qr_codes?.toString() || '0',
      customer.total_scans?.toString() || '0',
      customer.total_reviews?.toString() || '0',
    ];

    rowData.forEach((data, colIndex) => {
      doc.text(data, margin + colIndex * colWidth, yPosition);
    });
    yPosition += 4;
  });

  // Add footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin - 20, pageHeight - 10);
  }

  const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
  const exportFilename = filename || `customers_export_${new Date().toISOString().split('T')[0]}.pdf`;

  // Set response headers for file download
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
  res.setHeader('Content-Length', pdfBuffer.length);

  return res.status(200).send(pdfBuffer);
}

async function exportQRCodesPDF(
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

  const query = `
    SELECT 
      qc.code,
      b.name as business_name,
      COALESCE(bt.name, 'Unknown') as business_type,
      qc.target_url,
      qc.is_active,
      qc.scan_count,
      COALESCE(u.name, 'System') as created_by,
      qc.created_at
    FROM qr_codes qc
    LEFT JOIN businesses b ON qc.business_id = b.id
    LEFT JOIN business_types bt ON b.business_type_id = bt.id
    LEFT JOIN users u ON qc.created_by = u.id
    ${whereClause}
    ORDER BY qc.created_at DESC
    LIMIT 1000
  `;

  const qrCodes = await db.query(query, queryParams);

  // Create PDF
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  const margin = 20;
  let yPosition = margin;

  // Add title
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('QR Codes Export Report', margin, yPosition);
  yPosition += 10;

  // Add export info
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Generated on: ${new Date().toLocaleString()}`, margin, yPosition);
  yPosition += 5;
  doc.text(`Total QR codes: ${qrCodes.length}`, margin, yPosition);
  yPosition += 15;

  // Add table headers
  const headers = ['Code', 'Business', 'Type', 'Status', 'Scans', 'Created'];
  const colWidth = (pageWidth - 2 * margin) / headers.length;
  
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  headers.forEach((header, index) => {
    doc.text(header, margin + index * colWidth, yPosition);
  });
  yPosition += 5;

  // Add line under headers
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 5;

  // Add QR code data
  doc.setFont('helvetica', 'normal');
  qrCodes.forEach((qr, index) => {
    if (yPosition > pageHeight - 30) {
      doc.addPage();
      yPosition = margin;
    }

    const rowData = [
      qr.code || 'N/A',
      qr.business_name?.substring(0, 12) || 'Unknown',
      qr.business_type?.substring(0, 8) || 'Unknown',
      qr.is_active ? 'Active' : 'Inactive',
      qr.scan_count?.toString() || '0',
      new Date(qr.created_at).toLocaleDateString() || 'N/A',
    ];

    rowData.forEach((data, colIndex) => {
      doc.text(data, margin + colIndex * colWidth, yPosition);
    });
    yPosition += 4;
  });

  // Add footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin - 20, pageHeight - 10);
  }

  const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
  const exportFilename = filename || `qr_codes_export_${new Date().toISOString().split('T')[0]}.pdf`;

  // Set response headers for file download
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
  res.setHeader('Content-Length', pdfBuffer.length);

  return res.status(200).send(pdfBuffer);
}

async function exportAnalyticsPDF(
  req: NextApiRequest & { user: any },
  res: NextApiResponse,
  filters: any = {},
  columns?: string[],
  filename?: string
) {
  // Set default date range (last 30 days)
  const dateFrom = filters.date_from || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const dateTo = filters.date_to || new Date().toISOString();

  // Get analytics summary
  const summaryQuery = `
    SELECT 
      COUNT(DISTINCT b.id) as total_customers,
      COUNT(DISTINCT qc.id) as total_qr_codes,
      COUNT(DISTINCT CASE WHEN qc.is_active = true THEN qc.id END) as active_qr_codes,
      SUM(qc.scan_count) as total_scans,
      COUNT(DISTINCT r.id) as total_reviews,
      COUNT(DISTINCT CASE WHEN r.rating >= 4 THEN r.id END) as positive_reviews
    FROM businesses b
    LEFT JOIN qr_codes qc ON b.id = qc.business_id
    LEFT JOIN reviews r ON b.id = r.business_id
  `;

  const summary = await db.queryOne(summaryQuery);

  // Get top performing customers
  const topCustomersQuery = `
    SELECT 
      b.name,
      COALESCE(bt.name, 'Unknown') as business_type,
      COALESCE(qr_stats.total_scans, 0) as total_scans,
      COALESCE(review_stats.positive_reviews, 0) as positive_reviews
    FROM businesses b
    LEFT JOIN business_types bt ON b.business_type_id = bt.id
    LEFT JOIN (
      SELECT business_id, SUM(scan_count) as total_scans
      FROM qr_codes
      GROUP BY business_id
    ) qr_stats ON b.id = qr_stats.business_id
    LEFT JOIN (
      SELECT business_id, COUNT(CASE WHEN rating >= 4 THEN 1 END) as positive_reviews
      FROM reviews
      GROUP BY business_id
    ) review_stats ON b.id = review_stats.business_id
    ORDER BY qr_stats.total_scans DESC NULLS LAST
    LIMIT 10
  `;

  const topCustomers = await db.query(topCustomersQuery);

  // Create PDF
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;
  const margin = 20;
  let yPosition = margin;

  // Add title
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('Analytics Export Report', margin, yPosition);
  yPosition += 15;

  // Add date range
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Report Period: ${new Date(dateFrom).toLocaleDateString()} - ${new Date(dateTo).toLocaleDateString()}`, margin, yPosition);
  yPosition += 5;
  doc.text(`Generated on: ${new Date().toLocaleString()}`, margin, yPosition);
  yPosition += 15;

  // Add summary section
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Summary Statistics', margin, yPosition);
  yPosition += 10;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const summaryStats = [
    `Total Customers: ${summary?.total_customers || 0}`,
    `Total QR Codes: ${summary?.total_qr_codes || 0}`,
    `Active QR Codes: ${summary?.active_qr_codes || 0}`,
    `Total Scans: ${summary?.total_scans || 0}`,
    `Total Reviews: ${summary?.total_reviews || 0}`,
    `Positive Reviews: ${summary?.positive_reviews || 0}`,
  ];

  summaryStats.forEach(stat => {
    doc.text(stat, margin + 5, yPosition);
    yPosition += 5;
  });
  yPosition += 10;

  // Add top customers section
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('Top Performing Customers', margin, yPosition);
  yPosition += 10;

  // Table headers
  const headers = ['Customer Name', 'Business Type', 'Total Scans', 'Positive Reviews'];
  const colWidth = (pageWidth - 2 * margin) / headers.length;
  
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  headers.forEach((header, index) => {
    doc.text(header, margin + index * colWidth, yPosition);
  });
  yPosition += 5;

  // Add line under headers
  doc.line(margin, yPosition, pageWidth - margin, yPosition);
  yPosition += 5;

  // Add customer data
  doc.setFont('helvetica', 'normal');
  topCustomers.forEach((customer, index) => {
    if (yPosition > pageHeight - 30) {
      doc.addPage();
      yPosition = margin;
    }

    const rowData = [
      customer.name?.substring(0, 20) || 'N/A',
      customer.business_type?.substring(0, 15) || 'Unknown',
      customer.total_scans?.toString() || '0',
      customer.positive_reviews?.toString() || '0',
    ];

    rowData.forEach((data, colIndex) => {
      doc.text(data, margin + colIndex * colWidth, yPosition);
    });
    yPosition += 4;
  });

  // Add footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin - 20, pageHeight - 10);
  }

  const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
  const exportFilename = filename || `analytics_export_${new Date().toISOString().split('T')[0]}.pdf`;

  // Set response headers for file download
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${exportFilename}"`);
  res.setHeader('Content-Length', pdfBuffer.length);

  return res.status(200).send(pdfBuffer);
}

export default EndpointMiddleware.exportPdf(handler);