import { NextApiRequest, NextApiResponse } from 'next';
import { EndpointMiddleware } from '../../../../lib/middleware';
import { db } from '../../../../lib/db';
import { ApiResponse } from '../../../../types/database';

interface ExportJobStatus {
  id: string;
  type: 'customers' | 'qr_codes' | 'analytics';
  format: 'csv' | 'pdf';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  filename?: string;
  file_size?: number;
  download_url?: string;
  error_message?: string;
  rows_exported?: number;
  created_at: string;
  started_at?: string;
  completed_at?: string;
  estimated_completion?: string;
}

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse<ApiResponse<ExportJobStatus>>) {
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

    // Get export job status
    const jobQuery = `
      SELECT 
        id,
        type,
        format,
        status,
        progress,
        filename,
        file_size,
        download_url,
        error_message,
        rows_exported,
        created_at,
        started_at,
        completed_at
      FROM export_jobs
      WHERE id = $1 AND user_id = $2
    `;

    const job = await db.queryOne<ExportJobStatus>(jobQuery, [jobId, req.user.id]);

    if (!job) {
      return res.status(404).json({
        success: false,
        error: 'Export job not found',
        message: 'The requested export job does not exist or you do not have permission to access it',
      });
    }

    // Calculate estimated completion time for processing jobs
    let estimatedCompletion: string | undefined;
    if (job.status === 'processing' && job.started_at) {
      const startTime = new Date(job.started_at).getTime();
      const currentTime = new Date().getTime();
      const elapsedTime = currentTime - startTime;
      
      // Estimate based on progress (rough calculation)
      if (job.progress > 0) {
        const estimatedTotalTime = (elapsedTime / job.progress) * 100;
        const remainingTime = estimatedTotalTime - elapsedTime;
        const estimatedCompletionTime = new Date(currentTime + remainingTime);
        estimatedCompletion = estimatedCompletionTime.toISOString();
      }
    }

    const jobStatus: ExportJobStatus = {
      ...job,
      estimated_completion: estimatedCompletion,
    };

    return res.status(200).json({
      success: true,
      data: jobStatus,
      message: 'Export job status retrieved successfully',
    });

  } catch (error) {
    console.error('Export job status API error:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred',
    });
  }
}

export default EndpointMiddleware.exportCsv(handler);