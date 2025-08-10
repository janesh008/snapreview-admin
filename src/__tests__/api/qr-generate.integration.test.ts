import { createMocks } from 'node-mocks-http';
import { NextApiRequest, NextApiResponse } from 'next';
import handler from '../../pages/api/qr/generate';
import { AuthService } from '../../lib/auth';
import { db } from '../../lib/db';

// Mock dependencies
jest.mock('../../lib/auth');
jest.mock('../../lib/db');
jest.mock('../../lib/audit-logger');
jest.mock('qrcode');

const mockAuthService = AuthService as jest.Mocked<typeof AuthService>;
const mockDb = db as jest.Mocked<typeof db>;
const QRCode = require('qrcode');

describe('/api/qr/generate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock auth
    mockAuthService.verifyToken.mockReturnValue({
      userId: 'test-user-id',
      email: 'test@example.com',
      role: 'qr_manager' as any,
    });
    
    mockAuthService.getUserById.mockResolvedValue({
      id: 'test-user-id',
      email: 'test@example.com',
      name: 'Test User',
      role: 'qr_manager' as any,
      created_at: '2023-01-01T00:00:00Z',
      updated_at: '2023-01-01T00:00:00Z',
    });

    // Mock QR code generation
    QRCode.toDataURL.mockResolvedValue('data:image/png;base64,mockdata');
    QRCode.toString.mockResolvedValue('<svg>mock svg</svg>');
  });

  describe('POST', () => {
    it('should generate single QR code', async () => {
      // Mock database operations
      mockDb.queryOne
        .mockResolvedValueOnce(null) // Code uniqueness check
        .mockResolvedValueOnce({ id: 'qr-id-123' }); // Insert result

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
        },
        body: {
          business_id: 'business-123',
          target_url: 'https://example.com',
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(201);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toMatchObject({
        id: 'qr-id-123',
        code: expect.stringMatching(/^[A-Z0-9]{8}$/),
        url: expect.stringMatching(/^https:\/\/review\.snapreview\.ai\/[A-Z0-9]{8}$/),
        images: {
          png: 'data:image/png;base64,mockdata',
          svg: '<svg>mock svg</svg>',
        },
      });
    });

    it('should generate bulk QR codes', async () => {
      // Mock database operations for bulk generation
      for (let i = 0; i < 3; i++) {
        mockDb.queryOne
          .mockResolvedValueOnce(null) // Code uniqueness check
          .mockResolvedValueOnce({ id: `qr-id-${i + 1}` }); // Insert result
      }

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
        },
        body: {
          business_id: 'business-123',
          target_url: 'https://example.com',
          quantity: 3,
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(201);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.generated).toBe(3);
      expect(data.data.qr_codes).toHaveLength(3);
    });

    it('should reject unauthorized requests', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          business_id: 'business-123',
          target_url: 'https://example.com',
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(401);
    });

    it('should validate request body', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: 'Bearer valid-token',
        },
        body: {
          // Missing required fields
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(422);
    });

    it('should reject non-POST methods', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: 'Bearer valid-token',
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Method not allowed');
    });
  });
});