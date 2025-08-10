import { createMocks } from 'node-mocks-http';
import { NextApiRequest, NextApiResponse } from 'next';
import statsHandler from '../../pages/api/dashboard/stats';
import trendsHandler from '../../pages/api/dashboard/trends';
import performanceHandler from '../../pages/api/dashboard/performance';
import reviewsHandler from '../../pages/api/dashboard/reviews';
import metricsHandler from '../../pages/api/dashboard/metrics';
import { AnalyticsQueries } from '../../lib/queries/analytics';
import { dashboardCache } from '../../lib/dashboard-cache';

// Mock the dependencies
jest.mock('../../lib/queries/analytics');
jest.mock('../../lib/audit-logger');
jest.mock('../../lib/dashboard-cache');

const mockAnalyticsQueries = AnalyticsQueries as jest.Mocked<typeof AnalyticsQueries>;

describe('/api/dashboard/* endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Mock user authentication
    (require('../../lib/middleware').withAuth as jest.Mock).mockImplementation((handler: any) => {
      return (req: NextApiRequest, res: NextApiResponse) => {
        req.user = {
          id: 'test-user-id',
          email: 'test@example.com',
          role: 'admin'
        };
        return handler(req, res);
      };
    });

    // Mock rate limiting
    (require('../../lib/rate-limit').withRateLimit as jest.Mock).mockImplementation((handler: any) => {
      return handler;
    });

    // Mock audit logging
    (require('../../lib/audit-logger').logActivity as jest.Mock).mockResolvedValue(undefined);
  });

  describe('/api/dashboard/stats', () => {
    it('should return dashboard statistics successfully', async () => {
      const mockStats = {
        total_customers: 150,
        total_qr_codes: 500,
        active_qr_codes: 450,
        total_positive_reviews: 1200,
        weekly_trends: [
          { date: '2024-01-01', qr_scans: 100, reviews: 50, new_customers: 5 },
          { date: '2024-01-02', qr_scans: 120, reviews: 60, new_customers: 8 }
        ],
        monthly_trends: [
          { date: '2024-01-01', qr_scans: 3000, reviews: 1500, new_customers: 150 }
        ]
      };

      mockAnalyticsQueries.getDashboardStats.mockResolvedValue(mockStats);
      (dashboardCache.get as jest.Mock).mockReturnValue(null);

      const { req, res } = createMocks({
        method: 'GET',
        query: { include_trends: 'true' }
      });

      await statsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toEqual(mockStats);
      expect(data.message).toContain('Dashboard statistics retrieved successfully');
    });

    it('should return cached data when available', async () => {
      const mockStats = {
        total_customers: 150,
        total_qr_codes: 500,
        active_qr_codes: 450,
        total_positive_reviews: 1200,
        weekly_trends: [],
        monthly_trends: []
      };

      (dashboardCache.get as jest.Mock).mockReturnValue(mockStats);

      const { req, res } = createMocks({
        method: 'GET',
        query: {}
      });

      await statsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toEqual(mockStats);
      expect(data.message).toContain('cached');
      expect(mockAnalyticsQueries.getDashboardStats).not.toHaveBeenCalled();
    });

    it('should handle invalid request method', async () => {
      const { req, res } = createMocks({
        method: 'POST'
      });

      await statsHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Method not allowed');
    });
  });

  describe('/api/dashboard/trends', () => {
    it('should return trend data successfully', async () => {
      const mockTrends = [
        { period: '2024-01-01', total_scans: 100, unique_scans: 80, qr_codes_scanned: 20 },
        { period: '2024-01-02', total_scans: 120, unique_scans: 95, qr_codes_scanned: 25 }
      ];

      mockAnalyticsQueries.getScanAnalytics.mockResolvedValue(mockTrends);
      (dashboardCache.get as jest.Mock).mockReturnValue(null);

      const { req, res } = createMocks({
        method: 'GET',
        query: { period: 'day', limit: '7' }
      });

      await trendsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.period).toBe('day');
      expect(data.data.data).toEqual(mockTrends);
      expect(data.data.summary).toBeDefined();
    });

    it('should validate request parameters', async () => {
      const { req, res } = createMocks({
        method: 'GET',
        query: { period: 'invalid', limit: '1000' }
      });

      await trendsHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
    });
  });

  describe('/api/dashboard/performance', () => {
    it('should return QR code performance data', async () => {
      const mockPerformance = [
        {
          qr_code_id: 'qr1',
          code: 'ABC12345',
          business_name: 'Test Business',
          scan_count: 100,
          unique_scans: 80,
          conversion_rate: 80.0,
          last_scan: '2024-01-01T10:00:00Z'
        }
      ];

      mockAnalyticsQueries.getQRCodePerformance.mockResolvedValue(mockPerformance);
      (dashboardCache.get as jest.Mock).mockReturnValue(null);

      const { req, res } = createMocks({
        method: 'GET',
        query: { type: 'qr_codes', limit: '10' }
      });

      await performanceHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.type).toBe('qr_codes');
      expect(data.data.data).toEqual(mockPerformance);
      expect(data.data.summary).toBeDefined();
    });

    it('should return customer performance data', async () => {
      const mockCustomers = [
        {
          customer_id: 'cust1',
          customer_name: 'Test Customer',
          business_type: 'Restaurant',
          total_qr_codes: 5,
          total_scans: 500,
          positive_reviews: 100,
          engagement_score: 85.5
        }
      ];

      mockAnalyticsQueries.getTopPerformingCustomers.mockResolvedValue(mockCustomers);
      (dashboardCache.get as jest.Mock).mockReturnValue(null);

      const { req, res } = createMocks({
        method: 'GET',
        query: { type: 'customers', limit: '10' }
      });

      await performanceHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.type).toBe('customers');
      expect(data.data.data).toEqual(mockCustomers);
    });
  });

  describe('/api/dashboard/reviews', () => {
    it('should return review distribution data', async () => {
      const mockReviewDistribution = {
        total_reviews: 1000,
        positive_reviews: 800,
        negative_reviews: 150,
        filtered_reviews: 50,
        positive_percentage: 80,
        negative_percentage: 15,
        filtered_percentage: 5
      };

      mockAnalyticsQueries.getReviewDistribution.mockResolvedValue(mockReviewDistribution);
      (dashboardCache.get as jest.Mock).mockReturnValue(null);

      const { req, res } = createMocks({
        method: 'GET'
      });

      await reviewsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.distribution).toEqual(mockReviewDistribution);
      expect(data.data.insights).toBeDefined();
      expect(data.data.insights.dominant_sentiment).toBe('positive');
    });
  });

  describe('/api/dashboard/metrics', () => {
    it('should return system metrics', async () => {
      const mockMetrics = [
        {
          id: 'metric1',
          metric_name: 'daily_qr_scans',
          metric_value: 100,
          metric_date: '2024-01-01',
          created_at: '2024-01-01T10:00:00Z'
        },
        {
          id: 'metric2',
          metric_name: 'daily_qr_scans',
          metric_value: 120,
          metric_date: '2024-01-02',
          created_at: '2024-01-02T10:00:00Z'
        }
      ];

      mockAnalyticsQueries.getSystemMetrics.mockResolvedValue(mockMetrics);
      (dashboardCache.get as jest.Mock).mockReturnValue(null);

      const { req, res } = createMocks({
        method: 'GET',
        query: { metric_name: 'daily_qr_scans', limit: '30' }
      });

      await metricsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.metrics).toBeDefined();
      expect(data.data.summaries).toBeDefined();
      expect(data.data.total_metrics).toBe(2);
    });

    it('should calculate daily metrics when requested', async () => {
      mockAnalyticsQueries.calculateDailyMetrics.mockResolvedValue(undefined);
      mockAnalyticsQueries.getSystemMetrics.mockResolvedValue([]);
      (dashboardCache.get as jest.Mock).mockReturnValue(null);

      const { req, res } = createMocks({
        method: 'GET',
        query: { calculate_daily: 'true' }
      });

      await metricsHandler(req, res);

      expect(mockAnalyticsQueries.calculateDailyMetrics).toHaveBeenCalled();
      expect(res._getStatusCode()).toBe(200);
    });

    it('should handle POST request for metric calculation (admin only)', async () => {
      mockAnalyticsQueries.calculateDailyMetrics.mockResolvedValue(undefined);

      const { req, res } = createMocks({
        method: 'POST',
        body: { date: '2024-01-01' }
      });

      await metricsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.calculated_date).toBe('2024-01-01');
      expect(mockAnalyticsQueries.calculateDailyMetrics).toHaveBeenCalledWith('2024-01-01');
    });

    it('should deny POST request for non-admin users', async () => {
      // Mock user with insufficient permissions
      (require('../../lib/middleware').withAuth as jest.Mock).mockImplementation((handler: any) => {
        return (req: NextApiRequest, res: NextApiResponse) => {
          req.user = {
            id: 'test-user-id',
            email: 'test@example.com',
            role: 'analyst'
          };
          return handler(req, res);
        };
      });

      const { req, res } = createMocks({
        method: 'POST',
        body: { date: '2024-01-01' }
      });

      await metricsHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Forbidden');
    });
  });

  describe('Error handling', () => {
    it('should handle database errors gracefully', async () => {
      mockAnalyticsQueries.getDashboardStats.mockRejectedValue(new Error('Database connection failed'));
      (dashboardCache.get as jest.Mock).mockReturnValue(null);

      const { req, res } = createMocks({
        method: 'GET',
        query: {}
      });

      await statsHandler(req, res);

      expect(res._getStatusCode()).toBe(500);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
    });

    it('should handle validation errors', async () => {
      const { req, res } = createMocks({
        method: 'GET',
        query: { include_trends: 'invalid_boolean' }
      });

      await statsHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
    });
  });
});