import { NextApiRequest, NextApiResponse } from 'next';
import { EndpointMiddleware } from '../../../lib/middleware';
import { validateRequest, exportRequestSchema } from '../../../lib/validation';
import { db } from '../../../lib/db';
import { ApiResponse, PaginatedApiResponse } from '../../../types/database';

interface ExportJob {
  id: string;
  user_id: string;
  type: 'customers' | 'qr_codes' | 'analytics';
  format: 'csv' | 'pdf';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  filename?: string;
  file_size?: number;
  download_url?: string;
  error_message?: string;
  filters?: any;
  columns?: string[];
  rows_exported?: number;
  created_at: string;
  started_at?: string;
  completed_at?: string;
}

interface CreateExportJobRequest {
  type: 'customers' | 'qr_codes' | 'analytics';
  format: 'csv' | 'pdf';
  filters?: any;
  columns?: string[];
  filename?: string;
}

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse) {
  if (req.method === 'GET') {
    return await getExportJobs(req, res);
  } else if (req.method === 'POST') {
    return await createExportJob(req, res);
  } else {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }
}

async function getExportJobs(
  req: NextApiRequest & { user: any },
  res: NextApiResponse<PaginatedApiResponse<ExportJob>>
) {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let whereClause = 'WHERE user_id = $1';
    const queryParams: any[] = [req.user.id];
    let paramIndex = 2;

    if (status && typeof status === 'string') {
      whereClause += ` AND status = $${paramIndex}`;
      queryParams.push(status);
      paramIndex++;
    }

    // Get total count
    const countQuery = `
      SELECT COUNT(*) as total
      FROM export_jobs
      ${whereClause}
    `;
    const countResult = await db.queryOne(countQuery, queryParams);
    const total = parseInt(countResult?.total || '0');

    // Get export jobs
    const jobsQuery = `
      SELECT 
        id,
        user_id,
        type,
        format,
        status,
        progress,
        filename,
        file_size,
        download_url,
        error_message,
        filters,
        columns,
        rows_exported,
        created_at,
        started_at,
        completed_at
      FROM export_jobs
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
    `;

    const jobs = await db.query<ExportJob>(jobsQuery, [...queryParams, Number(limit), offset]);

    const totalPages = Math.ceil(total / Number(limit));

    return res.status(200).json({
      success: true,
      data: jobs,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages,
        hasNext: Number(page) < totalPages,
        hasPrev: Number(page) > 1,
      },
    });

  } catch (error) {
    console.error('Get export jobs API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

async function createExportJob(
  req: NextApiRequest & { user: any },
  res: NextApiResponse<ApiResponse<ExportJob>>
) {
  try {
    const { type, format, filters, columns, filename } = validateRequest(exportRequestSchema, req.body);

    // Create export job record
    const jobId = crypto.randomUUID();
    const exportFilename = filename || `${type}_export_${new Date().toISOString().split('T')[0]}.${format}`;

    const insertQuery = `
      INSERT INTO export_jobs (
        id, user_id, type, format, status, progress, filename, filters, columns, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
      RETURNING *
    `;

    const job = await db.queryOne<ExportJob>(insertQuery, [
      jobId,
      req.user.id,
      type,
      format,
      'pending',
      0,
      exportFilename,
      JSON.stringify(filters || {}),
      JSON.stringify(columns || []),
    ]);

    // In a production system, you would queue this job for background processing
    // For now, we'll process it immediately
    processExportJob(jobId, type, format, filters, columns, exportFilename, req.user.id);

    return res.status(201).json({
      success: true,
      data: job,
      message: 'Export job created successfully',
    });

  } catch (error) {
    console.error('Create export job API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

// Background job processing (in production, this would be handled by a job queue)
async function processExportJob(
  jobId: string,
  type: string,
  format: string,
  filters: any,
  columns: string[],
  filename: string,
  userId: string
) {
  try {
    // Update job status to processing
    await db.query(
      'UPDATE export_jobs SET status = $1, started_at = NOW(), progress = $2 WHERE id = $3',
      ['processing', 10, jobId]
    );

    let rowsExported = 0;
    let fileSize = 0;

    // Simulate export processing with progress updates
    for (let progress = 20; progress <= 90; progress += 20) {
      await new Promise(resolve => setTimeout(resolve, 500)); // Simulate processing time
      await db.query(
        'UPDATE export_jobs SET progress = $1 WHERE id = $2',
        [progress, jobId]
      );
    }

    // Get actual data count for the export
    if (type === 'customers') {
      const countQuery = 'SELECT COUNT(*) as count FROM businesses';
      const result = await db.queryOne(countQuery);
      rowsExported = parseInt(result?.count || '0');
    } else if (type === 'qr_codes') {
      const countQuery = 'SELECT COUNT(*) as count FROM qr_codes';
      const result = await db.queryOne(countQuery);
      rowsExported = parseInt(result?.count || '0');
    } else if (type === 'analytics') {
      const countQuery = 'SELECT COUNT(*) as count FROM businesses';
      const result = await db.queryOne(countQuery);
      rowsExported = parseInt(result?.count || '0');
    }

    // Simulate file size calculation
    fileSize = Math.floor(rowsExported * (format === 'csv' ? 150 : 300)); // Rough estimate

    // In a real implementation, you would:
    // 1. Generate the actual file
    // 2. Store it in cloud storage (S3, etc.)
    // 3. Generate a signed download URL
    const downloadUrl = `/api/export/download/${jobId}`;

    // Update job as completed
    await db.query(
      `UPDATE export_jobs 
       SET status = $1, progress = $2, completed_at = NOW(), 
           rows_exported = $3, file_size = $4, download_url = $5 
       WHERE id = $6`,
      ['completed', 100, rowsExported, fileSize, downloadUrl, jobId]
    );

  } catch (error) {
    console.error('Export job processing error:', error);
    
    // Update job as failed
    await db.query(
      'UPDATE export_jobs SET status = $1, error_message = $2, completed_at = NOW() WHERE id = $3',
      ['failed', error instanceof Error ? error.message : 'Unknown error', jobId]
    );
  }
}

export default EndpointMiddleware.exportCsv(handler);