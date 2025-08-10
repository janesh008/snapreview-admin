import { createMocks } from 'node-mocks-http';
import csvHandler from '../../pages/api/export/csv';
import pdfHandler from '../../pages/api/export/pdf';
import jobsHandler from '../../pages/api/export/jobs';
import statusHandler from '../../pages/api/export/status/[jobId]';
import downloadHandler from '../../pages/api/export/download/[jobId]';
import { db } from '../../lib/db';

// Mock the database
jest.mock('../../lib/db');
const mockDb = db as jest.Mocked<typeof db>;

// Mock the auth middleware
jest.mock('../../lib/auth', () => ({
  withAuth: (roles?: any) => (handler: any) => (req: any, res: any) => {
    req.user = { id: 'test-user-id', role: 'analyst' };
    return handler(req, res);
  },
  UserRole: {
    SUPER_ADMIN: 'super_admin',
    ADMIN: 'admin',
    ANALYST: 'analyst',
    QR_MANAGER: 'qr_manager',
  },
}));

// Mock the middleware
jest.mock('../../lib/middleware', () => ({
  EndpointMiddleware: {
    exportCsv: (handler: any) => handler,
    exportPdf: (handler: any) => handler,
  },
}));

describe('/api/export', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('CSV Export', () => {
    it('should export customers as CSV', async () => {
      const mockCustomers = [
        {
          id: '1',
          name: 'Test Business',
          business_type: 'Restaurant',
          location: 'New York',
          email: 'test@business.com',
          phone: '123-456-7890',
          total_qr_codes: 5,
          active_qr_codes: 3,
          total_scans: 150,
          positive_reviews: 10,
          negative_reviews: 2,
          total_reviews: 12,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      ];

      mockDb.query.mockResolvedValue(mockCustomers);

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          filters: { name: 'Test' },
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('text/csv');
      expect(res._getHeaders()['content-disposition']).toContain('attachment');
      
      const csvContent = res._getData();
      expect(csvContent).toContain('ID,NAME,BUSINESS TYPE');
      expect(csvContent).toContain('Test Business');
    });

    it('should export QR codes as CSV', async () => {
      const mockQRCodes = [
        {
          id: '1',
          code: 'ABC12345',
          business_name: 'Test Business',
          business_type: 'Restaurant',
          target_url: 'https://example.com',
          full_url: 'https://review.snapreview.ai/ABC12345',
          is_active: true,
          scan_count: 25,
          created_by: 'Admin User',
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      ];

      mockDb.query.mockResolvedValue(mockQRCodes);

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'qr_codes',
          format: 'csv',
          filters: { is_active: true },
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('text/csv');
      
      const csvContent = res._getData();
      expect(csvContent).toContain('ABC12345');
      expect(csvContent).toContain('Test Business');
    });

    it('should export analytics as CSV', async () => {
      const mockAnalytics = [
        {
          customer_id: '1',
          customer_name: 'Test Business',
          business_type: 'Restaurant',
          location: 'New York',
          total_qr_codes: 5,
          active_qr_codes: 3,
          total_scans: 150,
          scans_in_period: 50,
          total_reviews: 12,
          positive_reviews: 10,
          negative_reviews: 2,
          reviews_in_period: 5,
          engagement_level: 'High',
          customer_since: '2024-01-01T00:00:00Z',
          last_activity: '2024-01-15T00:00:00Z',
        },
      ];

      mockDb.query.mockResolvedValue(mockAnalytics);

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'analytics',
          format: 'csv',
          filters: { date_from: '2024-01-01', date_to: '2024-01-31' },
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('text/csv');
      
      const csvContent = res._getData();
      expect(csvContent).toContain('CUSTOMER ID,CUSTOMER NAME');
      expect(csvContent).toContain('Test Business');
    });

    it('should handle invalid export type', async () => {
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'invalid_type',
          format: 'csv',
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Invalid export type');
    });

    it('should handle method not allowed', async () => {
      const { req, res } = createMocks({
        method: 'GET',
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(405);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Method not allowed');
    });
  });

  describe('PDF Export', () => {
    it('should export customers as PDF', async () => {
      const mockCustomers = [
        {
          id: '1',
          name: 'Test Business',
          business_type: 'Restaurant',
          location: 'New York',
          email: 'test@business.com',
          phone: '123-456-7890',
          total_qr_codes: 5,
          active_qr_codes: 3,
          total_scans: 150,
          positive_reviews: 10,
          negative_reviews: 2,
          total_reviews: 12,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      ];

      mockDb.query.mockResolvedValue(mockCustomers);

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'pdf',
        },
      });

      await pdfHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('application/pdf');
      expect(res._getHeaders()['content-disposition']).toContain('attachment');
    });

    it('should export analytics summary as PDF', async () => {
      const mockSummary = {
        total_customers: 100,
        total_qr_codes: 500,
        active_qr_codes: 450,
        total_scans: 10000,
        total_reviews: 1200,
        positive_reviews: 1000,
      };

      const mockTopCustomers = [
        {
          name: 'Top Business',
          business_type: 'Restaurant',
          total_scans: 500,
          positive_reviews: 50,
        },
      ];

      mockDb.queryOne.mockResolvedValue(mockSummary);
      mockDb.query.mockResolvedValue(mockTopCustomers);

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'analytics',
          format: 'pdf',
        },
      });

      await pdfHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('application/pdf');
    });
  });

  describe('Export Jobs', () => {
    it('should create export job', async () => {
      const mockJob = {
        id: 'job-123',
        user_id: 'test-user-id',
        type: 'customers',
        format: 'csv',
        status: 'pending',
        progress: 0,
        filename: 'customers_export_2024-01-01.csv',
        created_at: '2024-01-01T00:00:00Z',
      };

      mockDb.queryOne.mockResolvedValue(mockJob);

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          filters: { name: 'Test' },
        },
      });

      await jobsHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(201);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.type).toBe('customers');
      expect(data.data.format).toBe('csv');
    });

    it('should get export jobs list', async () => {
      const mockJobs = [
        {
          id: 'job-123',
          user_id: 'test-user-id',
          type: 'customers',
          format: 'csv',
          status: 'completed',
          progress: 100,
          filename: 'customers_export_2024-01-01.csv',
          created_at: '2024-01-01T00:00:00Z',
        },
      ];

      const mockCount = { total: '1' };

      mockDb.queryOne.mockResolvedValue(mockCount);
      mockDb.query.mockResolvedValue(mockJobs);

      const { req, res } = createMocks({
        method: 'GET',
        query: { page: '1', limit: '20' },
      });

      await jobsHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toHaveLength(1);
      expect(data.pagination.total).toBe(1);
    });
  });

  describe('Export Job Status', () => {
    it('should get export job status', async () => {
      const mockJob = {
        id: 'job-123',
        type: 'customers',
        format: 'csv',
        status: 'processing',
        progress: 50,
        filename: 'customers_export_2024-01-01.csv',
        created_at: '2024-01-01T00:00:00Z',
        started_at: '2024-01-01T00:01:00Z',
      };

      mockDb.queryOne.mockResolvedValue(mockJob);

      const { req, res } = createMocks({
        method: 'GET',
        query: { jobId: 'job-123' },
      });

      await statusHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.status).toBe('processing');
      expect(data.data.progress).toBe(50);
    });

    it('should return 404 for non-existent job', async () => {
      mockDb.queryOne.mockResolvedValue(null);

      const { req, res } = createMocks({
        method: 'GET',
        query: { jobId: 'non-existent' },
      });

      await statusHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(404);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Export job not found');
    });
  });

  describe('Export Download', () => {
    it('should download completed export', async () => {
      const mockJob = {
        id: 'job-123',
        user_id: 'test-user-id',
        type: 'customers',
        format: 'csv',
        status: 'completed',
        filename: 'customers_export_2024-01-01.csv',
        filters: '{}',
        columns: '[]',
      };

      const mockCustomers = [
        {
          id: '1',
          name: 'Test Business',
          business_type: 'Restaurant',
          location: 'New York',
        },
      ];

      mockDb.queryOne.mockResolvedValue(mockJob);
      mockDb.query.mockResolvedValue(mockCustomers);

      const { req, res } = createMocks({
        method: 'GET',
        query: { jobId: 'job-123' },
      });

      await downloadHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('text/csv');
    });

    it('should return 400 for non-completed job', async () => {
      const mockJob = {
        id: 'job-123',
        user_id: 'test-user-id',
        type: 'customers',
        format: 'csv',
        status: 'processing',
        filename: 'customers_export_2024-01-01.csv',
      };

      mockDb.queryOne.mockResolvedValue(mockJob);

      const { req, res } = createMocks({
        method: 'GET',
        query: { jobId: 'job-123' },
      });

      await downloadHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Export not ready');
    });
  });

  describe('Error Handling', () => {
    it('should handle database errors in CSV export', async () => {
      mockDb.query.mockRejectedValue(new Error('Database connection failed'));

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(500);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Internal server error');
    });

    it('should handle validation errors', async () => {
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          // Missing required fields
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(500);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
    });
  });
});