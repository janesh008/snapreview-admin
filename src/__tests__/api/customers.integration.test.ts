import { NextApiRequest, NextApiResponse } from 'next';
import { createMocks } from 'node-mocks-http';
import { db } from '../../lib/db';
import { AuthService, UserRole } from '../../lib/auth';

// Mock the database
jest.mock('../../lib/db');
const mockDb = db as jest.Mocked<typeof db>;

// Mock the auth service and middleware
jest.mock('../../lib/auth', () => ({
  AuthService: {
    verifyToken: jest.fn(),
    getUserById: jest.fn(),
  },
  UserRole: {
    SUPER_ADMIN: 'super_admin',
    ADMIN: 'admin',
    ANALYST: 'analyst',
    QR_MANAGER: 'qr_manager',
  },
  withAuth: jest.fn(() => (handler: any) => handler),
}));

const mockAuthService = AuthService as jest.Mocked<typeof AuthService>;

// Import handlers after mocking
import customersHandler from '../../pages/api/customers/index';
import customerDetailHandler from '../../pages/api/customers/[id]';
import analyticsHandler from '../../pages/api/customers/analytics';
import scanActivityHandler from '../../pages/api/customers/scan-activity';

describe('/api/customers/* endpoints', () => {
  const mockUser = {
    id: 'user-123',
    email: 'admin@test.com',
    name: 'Admin User',
    role: UserRole.ADMIN,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  };

  const mockToken = 'mock-jwt-token';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock auth verification
    mockAuthService.verifyToken.mockReturnValue({
      userId: mockUser.id,
      email: mockUser.email,
      role: mockUser.role,
    });
    
    mockAuthService.getUserById.mockResolvedValue(mockUser);
  });

  describe('GET /api/customers', () => {
    it('should return paginated customer analytics', async () => {
      const mockCustomers = [
        {
          customer_id: 'customer-1',
          customer_name: 'Test Business 1',
          business_type: 'Restaurant',
          location: 'New York, NY',
          total_qr_codes: 5,
          total_scans: 150,
          positive_reviews: 25,
          negative_reviews: 3,
          filtered_reviews: 1,
          last_activity: '2024-01-15T10:00:00Z',
        },
        {
          customer_id: 'customer-2',
          customer_name: 'Test Business 2',
          business_type: 'Retail',
          location: 'Los Angeles, CA',
          total_qr_codes: 3,
          total_scans: 89,
          positive_reviews: 12,
          negative_reviews: 2,
          filtered_reviews: 0,
          last_activity: '2024-01-14T15:30:00Z',
        },
      ];

      mockDb.query.mockResolvedValue(mockCustomers);
      mockDb.queryOne.mockResolvedValue({ total: '2' });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: {
          page: '1',
          limit: '20',
          sort_by: 'customer_name',
          sort_order: 'ASC',
        },
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      await customersHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const responseData = JSON.parse(res._getData());
      
      expect(responseData.success).toBe(true);
      expect(responseData.data).toHaveLength(2);
      expect(responseData.data[0].customer_name).toBe('Test Business 1');
      expect(responseData.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      });
    });

    it('should apply filters correctly', async () => {
      mockDb.query.mockResolvedValue([]);
      mockDb.queryOne.mockResolvedValue({ total: '0' });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: {
          name: 'Restaurant',
          business_type: 'Food',
          location: 'New York',
          min_reviews: '10',
          max_reviews: '100',
        },
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      await customersHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockDb.query).toHaveBeenCalled();
      
      // Verify that the query includes filter conditions
      const queryCall = mockDb.query.mock.calls[0];
      const query = queryCall[0];
      const params = queryCall[1];
      
      expect(query).toContain('b.name ILIKE');
      expect(query).toContain('bt.name ILIKE');
      expect(query).toContain('b.address ILIKE');
      expect(query).toContain('HAVING');
      expect(params).toContain('%Restaurant%');
      expect(params).toContain('%Food%');
      expect(params).toContain('%New York%');
    });

    it('should return 401 for unauthorized requests', async () => {
      mockAuthService.verifyToken.mockReturnValue(null);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {},
      });

      await customersHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const responseData = JSON.parse(res._getData());
      expect(responseData.success).toBe(false);
      expect(responseData.error).toBe('No token provided');
    });

    it('should return 405 for non-GET methods', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      await customersHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
      const responseData = JSON.parse(res._getData());
      expect(responseData.success).toBe(false);
      expect(responseData.error).toBe('Method not allowed');
    });
  });

  describe('GET /api/customers/[id]', () => {
    it('should return detailed customer analytics', async () => {
      const customerId = 'customer-123';
      const mockCustomerDetail = {
        customer_id: customerId,
        customer_name: 'Test Business',
        business_type: 'Restaurant',
        location: 'New York, NY',
        email: 'test@business.com',
        phone: '+1234567890',
        total_qr_codes: 5,
        total_scans: 150,
        positive_reviews: 25,
        negative_reviews: 3,
        filtered_reviews: 1,
        last_activity: '2024-01-15T10:00:00Z',
        created_at: '2024-01-01T00:00:00Z',
      };

      const mockQRCodes = [
        {
          id: 'qr-1',
          code: 'ABC12345',
          scan_count: 75,
          created_at: '2024-01-01T00:00:00Z',
          is_active: true,
          target_url: 'https://example.com/review',
        },
        {
          id: 'qr-2',
          code: 'DEF67890',
          scan_count: 75,
          created_at: '2024-01-02T00:00:00Z',
          is_active: true,
          target_url: 'https://example.com/review2',
        },
      ];

      const mockRecentScans = [
        { date: '2024-01-15', scan_count: 10 },
        { date: '2024-01-14', scan_count: 8 },
      ];

      const mockReviewTrends = [
        { date: '2024-01-15', positive_reviews: 3, negative_reviews: 0 },
        { date: '2024-01-14', positive_reviews: 2, negative_reviews: 1 },
      ];

      mockDb.queryOne.mockResolvedValue(mockCustomerDetail);
      mockDb.query
        .mockResolvedValueOnce(mockQRCodes)
        .mockResolvedValueOnce(mockRecentScans)
        .mockResolvedValueOnce(mockReviewTrends);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { id: customerId },
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      await customerDetailHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const responseData = JSON.parse(res._getData());
      
      expect(responseData.success).toBe(true);
      expect(responseData.data.customer_id).toBe(customerId);
      expect(responseData.data.qr_codes).toHaveLength(2);
      expect(responseData.data.recent_scans).toHaveLength(2);
      expect(responseData.data.review_trends).toHaveLength(2);
    });

    it('should return 404 for non-existent customer', async () => {
      mockDb.queryOne.mockResolvedValue(null);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { id: 'non-existent-id' },
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      await customerDetailHandler(req, res);

      expect(res._getStatusCode()).toBe(404);
      const responseData = JSON.parse(res._getData());
      expect(responseData.success).toBe(false);
      expect(responseData.error).toBe('Customer not found');
    });
  });

  describe('GET /api/customers/analytics', () => {
    it('should return comprehensive customer analytics', async () => {
      const mockOverview = {
        total_customers: 100,
        active_customers: 75,
        new_customers_this_month: 15,
        avg_qr_codes_per_customer: 3.5,
        avg_scans_per_customer: 45.2,
      };

      const mockBusinessTypes = [
        { business_type: 'Restaurant', customer_count: 40, percentage: 40.0 },
        { business_type: 'Retail', customer_count: 30, percentage: 30.0 },
        { business_type: 'Service', customer_count: 30, percentage: 30.0 },
      ];

      const mockLocations = [
        { location: 'New York', customer_count: 25, percentage: 25.0 },
        { location: 'Los Angeles', customer_count: 20, percentage: 20.0 },
      ];

      const mockReviewDistribution = {
        customers_with_positive_reviews: 80,
        customers_with_negative_reviews: 20,
        customers_with_no_reviews: 10,
        avg_positive_reviews_per_customer: 15.5,
        avg_negative_reviews_per_customer: 2.1,
      };

      const mockEngagement = {
        high_engagement: 10,
        medium_engagement: 40,
        low_engagement: 35,
        no_engagement: 15,
      };

      const mockTrends = [
        { date: '2024-01-15', new_customers: 2, total_scans: 150, total_reviews: 25 },
        { date: '2024-01-14', new_customers: 1, total_scans: 120, total_reviews: 18 },
      ];

      mockDb.queryOne
        .mockResolvedValueOnce(mockOverview)
        .mockResolvedValueOnce(mockReviewDistribution)
        .mockResolvedValueOnce(mockEngagement);
      
      mockDb.query
        .mockResolvedValueOnce(mockBusinessTypes)
        .mockResolvedValueOnce(mockLocations)
        .mockResolvedValueOnce(mockTrends);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      await analyticsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const responseData = JSON.parse(res._getData());
      
      expect(responseData.success).toBe(true);
      expect(responseData.data.overview.total_customers).toBe(100);
      expect(responseData.data.business_type_distribution).toHaveLength(3);
      expect(responseData.data.location_distribution).toHaveLength(2);
      expect(responseData.data.trends).toHaveLength(2);
    });
  });

  describe('GET /api/customers/scan-activity', () => {
    it('should return scan activity data', async () => {
      const mockScanActivity = [
        {
          date: '2024-01-15T00:00:00Z',
          scan_count: '25',
          unique_qr_codes_scanned: '5',
          unique_visitors: '20',
        },
        {
          date: '2024-01-14T00:00:00Z',
          scan_count: '18',
          unique_qr_codes_scanned: '4',
          unique_visitors: '15',
        },
      ];

      const mockSummary = {
        total_scans: '150',
        avg_scans_per_day: '12.5',
      };

      const mockPeakScan = {
        peak_scan_date: '2024-01-15',
        peak_scan_count: '25',
      };

      const mockMostActiveQR = {
        code: 'ABC12345',
        scan_count: '75',
      };

      mockDb.query.mockResolvedValue(mockScanActivity);
      mockDb.queryOne
        .mockResolvedValueOnce(mockSummary)
        .mockResolvedValueOnce(mockPeakScan)
        .mockResolvedValueOnce(mockMostActiveQR);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: {
          group_by: 'day',
          limit: '30',
        },
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      await scanActivityHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const responseData = JSON.parse(res._getData());
      
      expect(responseData.success).toBe(true);
      expect(responseData.data.scan_activity).toHaveLength(2);
      expect(responseData.data.scan_activity[0].scan_count).toBe(25);
      expect(responseData.data.summary.total_scans).toBe(150);
      expect(responseData.data.summary.most_active_qr_code?.code).toBe('ABC12345');
    });

    it('should filter by customer_id when provided', async () => {
      const customerId = 'customer-123';
      
      mockDb.queryOne
        .mockResolvedValueOnce({ name: 'Test Business' }) // Customer name query
        .mockResolvedValueOnce({ total_scans: '50', avg_scans_per_day: '5.0' }) // Summary
        .mockResolvedValueOnce({ peak_scan_date: '2024-01-15', peak_scan_count: '10' }) // Peak
        .mockResolvedValueOnce({ code: 'ABC12345', scan_count: '25' }); // Most active QR

      mockDb.query.mockResolvedValue([]);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: {
          customer_id: customerId,
        },
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      await scanActivityHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const responseData = JSON.parse(res._getData());
      
      expect(responseData.success).toBe(true);
      expect(responseData.data.customer_id).toBe(customerId);
      expect(responseData.data.customer_name).toBe('Test Business');
    });
  });
});