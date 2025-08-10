import { NextApiRequest, NextApiResponse } from 'next';
import { EndpointMiddleware } from '../../../../lib/middleware';
import { db } from '../../../../lib/db';
import { ApiResponse } from '../../../../types/database';

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const { jobId } = req.query;

    if (!jobId || typeof jobId !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Invalid job ID',
        message: 'Job ID is required and must be a valid string',
      });
    }

    // Get export job details
    const jobQuery = `
      SELECT 
        id, user_id, type, format, status, filename, file_size, 
        filters, columns, error_message, created_at, completed_at
      FROM export_jobs
      WHERE id = $1 AND user_id = $2
    `;

    const job = await db.queryOne(jobQuery, [jobId, req.user.id]);

    if (!job) {
      return res.status(404).json({
        success: false,
        error: 'Export job not found',
        message: 'The requested export job does not exist or you do not have permission to access it',
      });
    }

    if (job.status !== 'completed') {
      return res.status(400).json({
        success: false,
        error: 'Export not ready',
        message: `Export job is in ${job.status} status. Only completed exports can be downloaded.`,
      });
    }

    // Parse filters and columns from JSON
    const filters = job.filters ? JSON.parse(job.filters) : {};
    const columns = job.columns ? JSON.parse(job.columns) : undefined;

    // Generate the export file on-demand
    if (job.format === 'csv') {
      return await generateCSVDownload(req, res, job.type, filters, columns, job.filename);
    } else if (job.format === 'pdf') {
      return await generatePDFDownload(req, res, job.type, filters, columns, job.filename);
    } else {
      return res.status(400).json({
        success: false,
        error: 'Invalid format',
        message: 'Export format must be either csv or pdf',
      });
    }

  } catch (error) {
    console.error('Export download API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

async function generateCSVDownload(
  req: NextApiRequest & { user: any },
  res: NextApiResponse,
  type: string,
  filters: any,
  columns?: string[],
  filename?: string
) {
  // Reuse the CSV generation logic from the csv.ts endpoint
  const csvEndpoint = await import('../csv');
  
  // Create a mock request with the export parameters
  const mockReq = {
    ...req,
    method: 'POST',
    body: {
      type,
      format: 'csv',
      filters,
      columns,
      filename,
    },
  };

  // Call the CSV export handler directly
  return csvEndpoint.default(mockReq as any, res);
}

async function generatePDFDownload(
  req: NextApiRequest & { user: any },
  res: NextApiResponse,
  type: string,
  filters: any,
  columns?: string[],
  filename?: string
) {
  // Reuse the PDF generation logic from the pdf.ts endpoint
  const pdfEndpoint = await import('../pdf');
  
  // Create a mock request with the export parameters
  const mockReq = {
    ...req,
    method: 'POST',
    body: {
      type,
      format: 'pdf',
      filters,
      columns,
      filename,
    },
  };

  // Call the PDF export handler directly
  return pdfEndpoint.default(mockReq as any, res);
}

export default EndpointMiddleware.exportCsv(handler);