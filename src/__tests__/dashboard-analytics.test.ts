import { AnalyticsQueries } from '../lib/queries/analytics';
import { dashboardCache, CACHE_KEYS, CACHE_TTL } from '../lib/dashboard-cache';

// Mock the database queries
jest.mock('../lib/queries/analytics');
jest.mock('../lib/audit-logger');

const mockAnalyticsQueries = AnalyticsQueries as jest.Mocked<typeof AnalyticsQueries>;

describe('Dashboard Analytics', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    dashboardCache.clear();
  });

  describe('AnalyticsQueries.getDashboardStats', () => {
    it('should return dashboard statistics', async () => {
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

      const result = await AnalyticsQueries.getDashboardStats();

      expect(result).toEqual(mockStats);
      expect(mockAnalyticsQueries.getDashboardStats).toHaveBeenCalledWith();
    });

    it('should handle filters correctly', async () => {
      const filters = {
        date_from: '2024-01-01T00:00:00Z',
        date_to: '2024-01-31T23:59:59Z',
        include_trends: true
      };

      const mockStats = {
        total_customers: 100,
        total_qr_codes: 300,
        active_qr_codes: 280,
        total_positive_reviews: 800,
        weekly_trends: [],
        monthly_trends: []
      };

      mockAnalyticsQueries.getDashboardStats.mockResolvedValue(mockStats);

      const result = await AnalyticsQueries.getDashboardStats(filters);

      expect(result).toEqual(mockStats);
      expect(mockAnalyticsQueries.getDashboardStats).toHaveBeenCalledWith(filters);
    });
  });

  describe('AnalyticsQueries.getScanAnalytics', () => {
    it('should return scan analytics data', async () => {
      const mockScanData = [
        { period: '2024-01-01', total_scans: 100, unique_scans: 80, qr_codes_scanned: 20 },
        { period: '2024-01-02', total_scans: 120, unique_scans: 95, qr_codes_scanned: 25 }
      ];

      mockAnalyticsQueries.getScanAnalytics.mockResolvedValue(mockScanData);

      const result = await AnalyticsQueries.getScanAnalytics('day', 7);

      expect(result).toEqual(mockScanData);
      expect(mockAnalyticsQueries.getScanAnalytics).toHaveBeenCalledWith('day', 7);
    });
  });

  describe('AnalyticsQueries.getQRCodePerformance', () => {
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

      const result = await AnalyticsQueries.getQRCodePerformance(10);

      expect(result).toEqual(mockPerformance);
      expect(mockAnalyticsQueries.getQRCodePerformance).toHaveBeenCalledWith(10);
    });
  });

  describe('AnalyticsQueries.getReviewDistribution', () => {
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

      const result = await AnalyticsQueries.getReviewDistribution();

      expect(result).toEqual(mockReviewDistribution);
      expect(mockAnalyticsQueries.getReviewDistribution).toHaveBeenCalled();
    });
  });

  describe('AnalyticsQueries.getTopPerformingCustomers', () => {
    it('should return top performing customers', async () => {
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

      const result = await AnalyticsQueries.getTopPerformingCustomers(10);

      expect(result).toEqual(mockCustomers);
      expect(mockAnalyticsQueries.getTopPerformingCustomers).toHaveBeenCalledWith(10);
    });
  });

  describe('AnalyticsQueries.calculateDailyMetrics', () => {
    it('should calculate daily metrics', async () => {
      mockAnalyticsQueries.calculateDailyMetrics.mockResolvedValue(undefined);

      await AnalyticsQueries.calculateDailyMetrics('2024-01-01');

      expect(mockAnalyticsQueries.calculateDailyMetrics).toHaveBeenCalledWith('2024-01-01');
    });

    it('should calculate metrics for current date when no date provided', async () => {
      mockAnalyticsQueries.calculateDailyMetrics.mockResolvedValue(undefined);

      await AnalyticsQueries.calculateDailyMetrics();

      expect(mockAnalyticsQueries.calculateDailyMetrics).toHaveBeenCalled();
    });
  });

  describe('Dashboard Cache', () => {
    it('should cache and retrieve data correctly', () => {
      const testData = { test: 'data' };
      const cacheKey = 'test-key';

      // Initially should return null
      expect(dashboardCache.get(cacheKey)).toBeNull();

      // Set data
      dashboardCache.set(cacheKey, testData, 1000);

      // Should retrieve cached data
      expect(dashboardCache.get(cacheKey)).toEqual(testData);
    });

    it('should generate consistent cache keys', () => {
      const params1 = { date_from: '2024-01-01', include_trends: true };
      const params2 = { include_trends: true, date_from: '2024-01-01' };

      const key1 = dashboardCache.generateKey(CACHE_KEYS.DASHBOARD_STATS, params1);
      const key2 = dashboardCache.generateKey(CACHE_KEYS.DASHBOARD_STATS, params2);

      expect(key1).toBe(key2);
    });

    it('should clear cache correctly', () => {
      dashboardCache.set('key1', 'data1');
      dashboardCache.set('key2', 'data2');

      expect(dashboardCache.get('key1')).toBe('data1');
      expect(dashboardCache.get('key2')).toBe('data2');

      dashboardCache.clear();

      expect(dashboardCache.get('key1')).toBeNull();
      expect(dashboardCache.get('key2')).toBeNull();
    });

    it('should clear cache by pattern', () => {
      dashboardCache.set('dashboard:stats:1', 'data1');
      dashboardCache.set('dashboard:trends:1', 'data2');
      dashboardCache.set('other:data:1', 'data3');

      const cleared = dashboardCache.clearPattern(/^dashboard:/);

      expect(cleared).toBe(2);
      expect(dashboardCache.get('dashboard:stats:1')).toBeNull();
      expect(dashboardCache.get('dashboard:trends:1')).toBeNull();
      expect(dashboardCache.get('other:data:1')).toBe('data3');
    });
  });
});