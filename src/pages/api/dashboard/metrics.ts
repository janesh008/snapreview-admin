import { NextApiRequest, NextApiResponse } from 'next';
import { ApiErrorHandler, ApiErrorCode, ApiException } from '../../../lib/api-error-handler';
import { AuditLogger, AuditAction, ResourceType } from '../../../lib/audit-logger';
import { AnalyticsQueries } from '../../../lib/queries/analytics';
import { apiMiddleware } from '../../../lib/api-error-handler';
import { requirePermissions, Permission } from '../../../lib/rbac';
import { validateRequest } from '../../../lib/validation';
import { SystemMetric } from '../../../types/database';
import { z } from 'zod';

// Validation schema for metrics request
const metricsRequestSchema = z.object({
  metric_name: z.string().optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  calculate_daily: z.boolean().default(false),
  limit: z.number().int().min(1).max(365).default(30),
});

type MetricsRequest = z.infer<typeof metricsRequestSchema>;

// Cache configuration
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes for metrics data
const cache = new Map<string, { data: any; timestamp: number }>();

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === 'GET') {
    return await handleGetMetrics(req, res);
  } else if (req.method === 'POST') {
    return await handleCalculateMetrics(req, res);
  } else {
    return ApiErrorHandler.sendError(res, new ApiException(
      `Method ${req.method} Not Allowed`,
      ApiErrorCode.METHOD_NOT_ALLOWED
    ), req, req.user?.id);
  }
}

async function handleGetMetrics(req: NextApiRequest, res: NextApiResponse) {
  // Validate request parameters
  const params = validateRequest(metricsRequestSchema, req.query);
  
  // Create cache key
  const cacheKey = JSON.stringify(params);
  const cachedData = cache.get(cacheKey);
  
  // Check cache
  if (cachedData && (Date.now() - cachedData.timestamp) < CACHE_TTL) {
    await AuditLogger.logApiAccess(req, req.user?.id || 'system', {
      action: AuditAction.VIEW_DASHBOARD,
      resource_type: ResourceType.API,
      details: { params, cache_key: cacheKey },
      description: 'Dashboard metrics cache hit.',
    });

    return ApiErrorHandler.sendSuccess(res, cachedData.data, 'System metrics retrieved successfully (cached)');
  }

  // Calculate daily metrics if requested
  if (params.calculate_daily) {
    const today = new Date().toISOString().split('T')[0];
    await AnalyticsQueries.calculateDailyMetrics(today);
  }

  // Fetch system metrics
  const metrics = await AnalyticsQueries.getSystemMetrics(
    params.metric_name,
    params.start_date,
    params.end_date
  );

  // Group metrics by name for easier consumption
  const groupedMetrics: Record<string, SystemMetric[]> = {};
  metrics.forEach(metric => {
    if (!groupedMetrics[metric.metric_name]) {
      groupedMetrics[metric.metric_name] = [];
    }
    groupedMetrics[metric.metric_name].push(metric);
  });

  // Calculate summaries for each metric type
  const metricSummaries = Object.keys(groupedMetrics).map(metricName => {
    const metricData = groupedMetrics[metricName];
    const values = metricData.map(m => m.metric_value);
    
    return {
      metric_name: metricName,
      data_points: metricData.length,
      latest_value: values[0] || 0,
      total_value: values.reduce((sum, val) => sum + val, 0),
      average_value: values.length > 0 ? Math.round(values.reduce((sum, val) => sum + val, 0) / values.length) : 0,
      max_value: Math.max(...values, 0),
      min_value: Math.min(...values, 0),
      trend: values.length > 1 ? (values[0] > values[values.length - 1] ? 'increasing' : 'decreasing') : 'stable'
    };
  });

  const responseData = {
    metrics: groupedMetrics,
    summaries: metricSummaries,
    total_metrics: metrics.length,
    date_range: {
      start: params.start_date,
      end: params.end_date
    }
  };

  // Cache the results
  cache.set(cacheKey, {
    data: responseData,
    timestamp: Date.now()
  });

  // Log successful retrieval
  await AuditLogger.logApiAccess(req, req.user?.id || 'system', {
    action: AuditAction.VIEW_DASHBOARD,
    resource_type: ResourceType.API,
    details: { 
      params,
      metrics_count: metrics.length,
      metric_types: Object.keys(groupedMetrics)
    },
    description: 'System metrics retrieved successfully.',
  });

  return ApiErrorHandler.sendSuccess(res, responseData, 'System metrics retrieved successfully');
}

async function handleCalculateMetrics(req: NextApiRequest, res: NextApiResponse) {
  // Only allow super_admin and admin roles to trigger metric calculations
  if (!req.user || !['super_admin', 'admin'].includes(req.user.role)) {
    return ApiErrorHandler.sendError(res, new ApiException(
      'Insufficient permissions to calculate metrics',
      ApiErrorCode.FORBIDDEN
    ), req, req.user?.id);
  }

  const calculateRequestSchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    force_recalculate: z.boolean().default(false)
  });

  const params = validateRequest(calculateRequestSchema, req.body);
  const targetDate = params.date || new Date().toISOString().split('T')[0];

  // Calculate daily metrics
  await AnalyticsQueries.calculateDailyMetrics(targetDate);

  // Clear relevant cache entries
  cache.clear();

  // Log the calculation
  await AuditLogger.logApiAccess(req, req.user.id, {
    action: AuditAction.SYSTEM_UPDATE,
    resource_type: ResourceType.SYSTEM,
    details: { 
      target_date: targetDate,
      force_recalculate: params.force_recalculate
    },
    description: `Daily metrics calculated for ${targetDate}`,
  });

  return ApiErrorHandler.sendSuccess(res, { 
    calculated_date: targetDate,
    timestamp: new Date().toISOString()
  }, `Daily metrics calculated successfully for ${targetDate}`);
}

export default apiMiddleware({
  allowedMethods: ['GET', 'POST'],
  requireAuth: true,
})(requirePermissions(Permission.VIEW_DASHBOARD)(handler));