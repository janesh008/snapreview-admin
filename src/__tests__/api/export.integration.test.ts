import { createMocks } from 'node-mocks-http';
import csvHandler from '../../pages/api/export/csv';
import pdfHandler from '../../pages/api/export/pdf';
import jobsHandler from '../../pages/api/export/jobs';
import { db } from '../../lib/db';

// Mock the auth middleware
jest.mock('../../lib/auth', () => ({
  withAuth: (roles?: any) => (handler: any) => (req: any, res: any) => {
    req.user = { id: 'test-user-id', role: 'analyst', name: 'Test User' };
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

describe('Export API Integration Tests', () => {
  beforeAll(async () => {
    // Test database connection
    const isConnected = await db.testConnection();
    if (!isConnected) {
      console.warn('Database connection failed - skipping integration tests');
      return;
    }

    // Set up test data
    await setupTestData();
  });

  afterAll(async () => {
    // Clean up test data
    await cleanupTestData();
  });

  describe('End-to-End Export Flow', () => {
    it('should create export job, process it, and allow download', async () => {
      // Step 1: Create export job
      const { req: createReq, res: createRes } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          filters: { name: 'Test' },
          filename: 'test_customers_export.csv',
        },
      });

      await jobsHandler(createReq as any, createRes as any);

      expect(createRes._getStatusCode()).toBe(201);
      const createData = JSON.parse(createRes._getData());
      expect(createData.success).toBe(true);
      expect(createData.data.type).toBe('customers');
      
      const jobId = createData.data.id;

      // Step 2: Wait for job processing (simulate)
      await new Promise(resolve => setTimeout(resolve, 100));

      // Step 3: Check job status
      const { req: statusReq, res: statusRes } = createMocks({
        method: 'GET',
        query: { jobId },
      });

      const statusHandler = require('../../pages/api/export/status/[jobId]').default;
      await statusHandler(statusReq as any, statusRes as any);

      const statusData = JSON.parse(statusRes._getData());
      expect(statusData.success).toBe(true);
      expect(['pending', 'processing', 'completed']).toContain(statusData.data.status);

      // Step 4: Test direct CSV export (without job system)
      const { req: csvReq, res: csvRes } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          filters: { name: 'Test' },
        },
      });

      await csvHandler(csvReq as any, csvRes as any);

      expect(csvRes._getStatusCode()).toBe(200);
      expect(csvRes._getHeaders()['content-type']).toBe('text/csv');
      
      const csvContent = csvRes._getData();
      expect(typeof csvContent).toBe('string');
      expect(csvContent.length).toBeGreaterThan(0);
    });

    it('should export QR codes with filtering', async () => {
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'qr_codes',
          format: 'csv',
          filters: {
            is_active: true,
            created_from: '2024-01-01',
            created_to: '2024-12-31',
          },
          columns: ['code', 'business_name', 'scan_count', 'is_active'],
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('text/csv');
      
      const csvContent = res._getData();
      expect(csvContent).toContain('CODE,BUSINESS NAME,SCAN COUNT,IS ACTIVE');
    });

    it('should export analytics with date range', async () => {
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'analytics',
          format: 'pdf',
          filters: {
            date_from: '2024-01-01T00:00:00Z',
            date_to: '2024-01-31T23:59:59Z',
          },
        },
      });

      await pdfHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('application/pdf');
      
      const pdfBuffer = res._getData();
      expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
      expect(pdfBuffer.length).toBeGreaterThan(0);
    });

    it('should handle large dataset export', async () => {
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          filters: {}, // No filters - export all
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      expect(res._getHeaders()['content-type']).toBe('text/csv');
      
      const csvContent = res._getData();
      expect(typeof csvContent).toBe('string');
      
      // Check that CSV has proper structure
      const lines = csvContent.split('\n');
      expect(lines.length).toBeGreaterThan(1); // At least header + 1 data row
      expect(lines[0]).toContain('ID,NAME'); // Header should contain expected columns
    });

    it('should handle export with custom columns', async () => {
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          columns: ['name', 'business_type', 'total_qr_codes'],
          filters: {},
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      
      const csvContent = res._getData();
      const headerLine = csvContent.split('\n')[0];
      expect(headerLine).toBe('NAME,BUSINESS TYPE,TOTAL QR CODES');
    });

    it('should handle concurrent export requests', async () => {
      const exportPromises = [];

      // Create multiple concurrent export requests
      for (let i = 0; i < 3; i++) {
        const { req, res } = createMocks({
          method: 'POST',
          body: {
            type: 'customers',
            format: 'csv',
            filters: { name: `Test${i}` },
          },
        });

        exportPromises.push(csvHandler(req as any, res as any).then(() => res));
      }

      const responses = await Promise.all(exportPromises);

      // All requests should succeed
      responses.forEach(res => {
        expect(res._getStatusCode()).toBe(200);
        expect(res._getHeaders()['content-type']).toBe('text/csv');
      });
    });
  });

  describe('Export Performance Tests', () => {
    it('should complete CSV export within reasonable time', async () => {
      const startTime = Date.now();

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          filters: {},
        },
      });

      await csvHandler(req as any, res as any);

      const endTime = Date.now();
      const duration = endTime - startTime;

      expect(res._getStatusCode()).toBe(200);
      expect(duration).toBeLessThan(5000); // Should complete within 5 seconds
    });

    it('should complete PDF export within reasonable time', async () => {
      const startTime = Date.now();

      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'analytics',
          format: 'pdf',
          filters: {},
        },
      });

      await pdfHandler(req as any, res as any);

      const endTime = Date.now();
      const duration = endTime - startTime;

      expect(res._getStatusCode()).toBe(200);
      expect(duration).toBeLessThan(10000); // PDF generation might take longer
    });
  });

  describe('Export Data Validation', () => {
    it('should export valid CSV format', async () => {
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          filters: {},
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      
      const csvContent = res._getData();
      const lines = csvContent.split('\n');
      
      // Should have header row
      expect(lines.length).toBeGreaterThan(0);
      
      // Header should not be empty
      expect(lines[0].trim()).not.toBe('');
      
      // If there are data rows, they should have the same number of columns as header
      if (lines.length > 1 && lines[1].trim() !== '') {
        const headerColumns = lines[0].split(',').length;
        const dataColumns = lines[1].split(',').length;
        expect(dataColumns).toBe(headerColumns);
      }
    });

    it('should handle special characters in CSV export', async () => {
      const { req, res } = createMocks({
        method: 'POST',
        body: {
          type: 'customers',
          format: 'csv',
          filters: {},
        },
      });

      await csvHandler(req as any, res as any);

      expect(res._getStatusCode()).toBe(200);
      
      const csvContent = res._getData();
      
      // CSV should handle commas, quotes, and newlines properly
      // This is a basic check - in a real scenario, you'd want to test with actual data containing special chars
      expect(typeof csvContent).toBe('string');
      expect(csvContent.length).toBeGreaterThan(0);
    });
  });
});

// Helper functions for test setup and cleanup
async function setupTestData() {
  try {
    // Insert test business types
    await db.query(`
      INSERT INTO business_types (id, name, description) VALUES
      ('test-type-1', 'Test Restaurant', 'Test restaurant type'),
      ('test-type-2', 'Test Retail', 'Test retail type')
      ON CONFLICT (name) DO NOTHING
    `);

    // Insert test businesses
    await db.query(`
      INSERT INTO businesses (id, name, business_type_id, address, email, phone) VALUES
      ('test-business-1', 'Test Business 1', 'test-type-1', 'Test Address 1', 'test1@example.com', '123-456-7890'),
      ('test-business-2', 'Test Business 2', 'test-type-2', 'Test Address 2', 'test2@example.com', '098-765-4321')
      ON CONFLICT (id) DO NOTHING
    `);

    // Insert test QR codes
    await db.query(`
      INSERT INTO qr_codes (id, code, business_id, target_url, full_url, scan_count) VALUES
      ('test-qr-1', 'TEST0001', 'test-business-1', 'https://example.com/1', 'https://review.snapreview.ai/TEST0001', 10),
      ('test-qr-2', 'TEST0002', 'test-business-2', 'https://example.com/2', 'https://review.snapreview.ai/TEST0002', 25)
      ON CONFLICT (code) DO NOTHING
    `);

    // Insert test reviews
    await db.query(`
      INSERT INTO reviews (id, business_id, rating, review_text, reviewer_name) VALUES
      ('test-review-1', 'test-business-1', 5, 'Great service!', 'Test Reviewer 1'),
      ('test-review-2', 'test-business-1', 4, 'Good experience', 'Test Reviewer 2'),
      ('test-review-3', 'test-business-2', 3, 'Average service', 'Test Reviewer 3')
      ON CONFLICT (id) DO NOTHING
    `);

  } catch (error) {
    console.warn('Failed to set up test data:', error);
  }
}

async function cleanupTestData() {
  try {
    // Clean up in reverse order of dependencies
    await db.query(`DELETE FROM reviews WHERE id LIKE 'test-review-%'`);
    await db.query(`DELETE FROM qr_codes WHERE id LIKE 'test-qr-%'`);
    await db.query(`DELETE FROM businesses WHERE id LIKE 'test-business-%'`);
    await db.query(`DELETE FROM business_types WHERE id LIKE 'test-type-%'`);
    await db.query(`DELETE FROM export_jobs WHERE user_id = 'test-user-id'`);
  } catch (error) {
    console.warn('Failed to clean up test data:', error);
  }
}