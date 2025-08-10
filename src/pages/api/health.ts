import { NextApiRequest, NextApiResponse } from 'next';
import { DatabaseUtils } from '@/lib/database-utils';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const dbHealth = await DatabaseUtils.healthCheck();
    
    const healthStatus = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      database: dbHealth,
      environment: process.env.NODE_ENV,
    };

    const statusCode = dbHealth.status === 'healthy' ? 200 : 503;
    
    return res.status(statusCode).json({
      success: dbHealth.status === 'healthy',
      data: healthStatus,
    });
  } catch (error) {
    console.error('Health check failed:', error);
    
    return res.status(503).json({
      success: false,
      error: 'Health check failed',
      data: {
        status: 'error',
        timestamp: new Date().toISOString(),
        database: {
          status: 'unhealthy',
          error: (error as Error).message,
        },
      },
    });
  }
}