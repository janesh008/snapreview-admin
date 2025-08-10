import { NextApiRequest, NextApiResponse } from 'next';
import { createMocks } from 'node-mocks-http';
import qrIndexHandler from '../../pages/api/qr/index';
import qrIdHandler from '../../pages/api/qr/[id]';
import qrGenerateHandler from '../../pages/api/qr/generate';
import qrBulkImportHandler from '../../pages/api/qr/bulk-import';
import qrMappingsHandler from '../../pages/api/qr/mappings';
import qrSearchHandler from '../../pages/api/qr/search';
import qrStatsHandler from '../../pages/api/qr/stats';
import qrScanHandler from '../../pages/api/qr/scan/[code]';
import { QRCodeQueries } from '../../lib/queries/qr-codes';
import { QRCodeUtils } from '../../lib/qr-utils';

// Mock dependencies
jest.mock('../../lib/queries/qr-codes');
jest.mock('../../lib/qr-utils');
jest.mock('../../lib/auth');
jest.mock('../../lib/rbac');
jest.mock('../../lib/rate-limit');
jest.mock('../../lib/audit-logger');
jest.mock('../../lib/api-error-handler');

const mockQRCodeQueries = QRCodeQueries as jest.Mocked<typeof QRCodeQueries>;
const mockQRCodeUtils = QRCodeUtils as jest.Mocked<typeof QRCodeUtils>;

// Mock auth middleware to pass through with user
jest.mock('../../lib/auth', () => ({
  withAuth: (handler: any) => (req: any, res: any) => {
    req.user = { id: 'test-user-id', role: 'qr_manager' };
    return handler(req, res);
  },
}));

jest.mock('../../lib/rbac', () => ({
  withRBAC: (roles: string[]) => (handler: any) => handler,
}));

jest.mock('../../lib/rate-limit', () => ({
  withRateLimit: (handler: any) => handler,
}));

jest.mock('../../lib/audit-logger', () => ({
  logActivity: jest.fn(),
}));

jest.mock('../../lib/api-error-handler', () => ({
  ApiErrorHandler: {
    sendError: jest.fn(),
  },
}));

describe('/api/qr API endpoints', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/qr', () => {
    it('should return paginated list of QR codes', async () => {
      const mockQRCodes = [
        {
          id: 'qr1',
          code: 'ABC12345',
          business_id: 'business1',
          target_url: 'https://example.com',
          full_url: 'https://review.snapreview.ai/ABC12345',
          is_active: true,
          scan_count: 10,
          created_by: 'user1',
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
          business_name: 'Test Business',
          business_type: 'Restaurant',
        },
      ];

      mockQRCodeQueries.getList.mockResolvedValue({
        data: mockQRCodes,
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
        },
      });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { page: '1', limit: '20' },
      });

      await qrIndexHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toEqual(mockQRCodes);
      expect(data.pagination).toBeDefined();
    });

    it('should handle filtering parameters', async () => {
      mockQRCodeQueries.getList.mockResolvedValue({
        data: [],
        pagination: {
          page: 1,
          limit: 20,
          total: 0,
          totalPages: 0,
          hasNext: false,
          hasPrev: false,
        },
      });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: {
          code: 'ABC',
          business_name: 'Test',
          is_active: 'true',
          min_scans: '5',
        },
      });

      await qrIndexHandler(req, res);

      expect(mockQRCodeQueries.getList).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'ABC',
          business_name: 'Test',
          is_active: true,
          min_scans: 5,
        })
      );
    });
  });

  describe('POST /api/qr', () => {
    it('should create a new QR code', async () => {
      const mockQRCode = {
        id: 'qr1',
        code: 'ABC12345',
        business_id: 'business1',
        target_url: 'https://example.com',
        full_url: 'https://review.snapreview.ai/ABC12345',
        is_active: true,
        scan_count: 0,
        created_by: 'test-user-id',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      mockQRCodeQueries.create.mockResolvedValue(mockQRCode);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          business_id: 'business1',
          target_url: 'https://example.com',
        },
      });

      await qrIndexHandler(req, res);

      expect(res._getStatusCode()).toBe(201);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toEqual(mockQRCode);
      expect(mockQRCodeQueries.create).toHaveBeenCalledWith({
        business_id: 'business1',
        target_url: 'https://example.com',
        created_by: 'test-user-id',
      });
    });

    it('should validate request body', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          business_id: 'invalid-uuid',
          target_url: 'not-a-url',
        },
      });

      await qrIndexHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
    });
  });

  describe('GET /api/qr/[id]', () => {
    it('should return QR code by ID', async () => {
      const mockQRCode = {
        id: 'qr1',
        code: 'ABC12345',
        business_id: 'business1',
        target_url: 'https://example.com',
        full_url: 'https://review.snapreview.ai/ABC12345',
        is_active: true,
        scan_count: 10,
        created_by: 'user1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        business_name: 'Test Business',
        business_type: 'Restaurant',
      };

      mockQRCodeQueries.getById.mockResolvedValue(mockQRCode);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { id: 'qr1' },
      });

      await qrIdHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toEqual(mockQRCode);
    });

    it('should return 404 for non-existent QR code', async () => {
      mockQRCodeQueries.getById.mockResolvedValue(null);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: { id: 'non-existent' },
      });

      await qrIdHandler(req, res);

      expect(res._getStatusCode()).toBe(404);
    });
  });

  describe('PUT /api/qr/[id]', () => {
    it('should update QR code', async () => {
      const existingQRCode = {
        id: 'qr1',
        code: 'ABC12345',
        business_id: 'business1',
        target_url: 'https://example.com',
        full_url: 'https://review.snapreview.ai/ABC12345',
        is_active: true,
        scan_count: 10,
        created_by: 'user1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        business_name: 'Test Business',
        business_type: 'Restaurant',
      };

      const updatedQRCode = {
        ...existingQRCode,
        target_url: 'https://updated.com',
        updated_at: '2024-01-02T00:00:00Z',
      };

      mockQRCodeQueries.getById.mockResolvedValue(existingQRCode);
      mockQRCodeQueries.update.mockResolvedValue(updatedQRCode);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'PUT',
        query: { id: 'qr1' },
        body: {
          target_url: 'https://updated.com',
        },
      });

      await qrIdHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.target_url).toBe('https://updated.com');
    });
  });

  describe('DELETE /api/qr/[id]', () => {
    it('should delete QR code', async () => {
      const existingQRCode = {
        id: 'qr1',
        code: 'ABC12345',
        business_id: 'business1',
        target_url: 'https://example.com',
        full_url: 'https://review.snapreview.ai/ABC12345',
        is_active: true,
        scan_count: 10,
        created_by: 'user1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        business_name: 'Test Business',
        business_type: 'Restaurant',
      };

      mockQRCodeQueries.getById.mockResolvedValue(existingQRCode);
      mockQRCodeQueries.delete.mockResolvedValue(true);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'DELETE',
        query: { id: 'qr1' },
      });

      await qrIdHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(mockQRCodeQueries.delete).toHaveBeenCalledWith('qr1');
    });
  });

  describe('POST /api/qr/generate', () => {
    it('should generate bulk QR codes', async () => {
      const mockQRCodes = [
        {
          id: 'qr1',
          code: 'ABC12345',
          business_id: 'business1',
          target_url: 'https://example.com',
          full_url: 'https://review.snapreview.ai/ABC12345',
          is_active: true,
          scan_count: 0,
          created_by: 'test-user-id',
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
        {
          id: 'qr2',
          code: 'DEF67890',
          business_id: 'business1',
          target_url: 'https://example.com',
          full_url: 'https://review.snapreview.ai/DEF67890',
          is_active: true,
          scan_count: 0,
          created_by: 'test-user-id',
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      ];

      mockQRCodeQueries.bulkCreate.mockResolvedValue(mockQRCodes);
      mockQRCodeUtils.generateQRCodeWithFormats.mockResolvedValue({
        code: 'ABC12345',
        url: 'https://review.snapreview.ai/ABC12345',
        png: 'data:image/png;base64,mock-png',
        svg: '<svg>mock-svg</svg>',
      });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          business_id: 'business1',
          target_url: 'https://example.com',
          quantity: 2,
        },
      });

      await qrGenerateHandler(req, res);

      expect(res._getStatusCode()).toBe(201);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.generated).toBe(2);
      expect(data.data.qr_codes).toHaveLength(2);
    });
  });

  describe('POST /api/qr/bulk-import', () => {
    it('should import QR codes from CSV data', async () => {
      const mockResult = {
        success: 2,
        failed: 0,
        errors: [],
        imported_codes: ['ABC12345', 'DEF67890'],
      };

      mockQRCodeQueries.bulkImport.mockResolvedValue(mockResult);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          csv_data: [
            { business_id: 'business1', target_url: 'https://example1.com' },
            { business_id: 'business2', target_url: 'https://example2.com' },
          ],
        },
      });

      await qrBulkImportHandler(req, res);

      expect(res._getStatusCode()).toBe(201);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.successful_imports).toBe(2);
      expect(data.data.failed_imports).toBe(0);
    });
  });

  describe('GET /api/qr/search', () => {
    it('should perform advanced search', async () => {
      const mockQRCodes = [
        {
          id: 'qr1',
          code: 'ABC12345',
          business_id: 'business1',
          target_url: 'https://example.com',
          full_url: 'https://review.snapreview.ai/ABC12345',
          is_active: true,
          scan_count: 10,
          created_by: 'user1',
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
          business_name: 'Test Business',
          business_type: 'Restaurant',
        },
      ];

      mockQRCodeQueries.getList.mockResolvedValue({
        data: mockQRCodes,
        pagination: {
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
          hasNext: false,
          hasPrev: false,
        },
      });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        query: {
          query: 'ABC',
          scan_activity: 'active',
        },
      });

      await qrSearchHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toHaveLength(1);
      expect(data.search_metadata).toBeDefined();
    });
  });

  describe('GET /api/qr/stats', () => {
    it('should return QR code statistics', async () => {
      const mockStats = {
        total_qr_codes: 100,
        active_qr_codes: 80,
        total_scans: 1000,
        scans_today: 50,
        scans_this_week: 300,
        scans_this_month: 800,
      };

      const mockTrending = [
        {
          id: 'qr1',
          code: 'ABC12345',
          business_name: 'Test Business',
          business_type: 'Restaurant',
          scan_count: 100,
          created_at: '2024-01-01T00:00:00Z',
        },
      ];

      mockQRCodeQueries.getStatistics.mockResolvedValue(mockStats);
      mockQRCodeQueries.getTrending.mockResolvedValue(mockTrending);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await qrStatsHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.overview).toBeDefined();
      expect(data.data.scan_activity).toBeDefined();
      expect(data.data.trending_codes).toBeDefined();
    });
  });

  describe('POST /api/qr/scan/[code]', () => {
    it('should record QR code scan', async () => {
      const mockQRCode = {
        id: 'qr1',
        code: 'ABC12345',
        business_id: 'business1',
        target_url: 'https://example.com',
        full_url: 'https://review.snapreview.ai/ABC12345',
        is_active: true,
        scan_count: 10,
        created_by: 'user1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        business_name: 'Test Business',
        business_type: 'Restaurant',
      };

      const mockScan = {
        id: 'scan1',
        qr_code_id: 'qr1',
        ip_address: '127.0.0.1',
        user_agent: 'test-agent',
        scanned_at: '2024-01-01T00:00:00Z',
      };

      mockQRCodeQueries.getByCode.mockResolvedValue(mockQRCode);
      mockQRCodeQueries.recordScan.mockResolvedValue(mockScan);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        query: { code: 'ABC12345' },
      });

      await qrScanHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.target_url).toBe('https://example.com');
      expect(mockQRCodeQueries.recordScan).toHaveBeenCalled();
    });

    it('should return 404 for non-existent QR code', async () => {
      mockQRCodeQueries.getByCode.mockResolvedValue(null);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        query: { code: 'INVALID1' },
      });

      await qrScanHandler(req, res);

      expect(res._getStatusCode()).toBe(404);
    });

    it('should return 410 for inactive QR code', async () => {
      const inactiveQRCode = {
        id: 'qr1',
        code: 'ABC12345',
        business_id: 'business1',
        target_url: 'https://example.com',
        full_url: 'https://review.snapreview.ai/ABC12345',
        is_active: false,
        scan_count: 10,
        created_by: 'user1',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        business_name: 'Test Business',
        business_type: 'Restaurant',
      };

      mockQRCodeQueries.getByCode.mockResolvedValue(inactiveQRCode);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        query: { code: 'ABC12345' },
      });

      await qrScanHandler(req, res);

      expect(res._getStatusCode()).toBe(410);
    });
  });
});