import { QRCodeUtils } from '../lib/qr-utils-fixed';
import { db } from '../lib/db';

// Mock the database
jest.mock('../lib/db', () => ({
  db: {
    queryOne: jest.fn(),
    query: jest.fn(),
  },
}));

// Mock QRCode library
jest.mock('qrcode', () => ({
  toDataURL: jest.fn(),
  toString: jest.fn(),
}));

const mockDb = db as jest.Mocked<typeof db>;
const QRCode = require('qrcode');

describe('QRCodeUtils', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('generateRandomCode', () => {
    it('should generate code of correct length', () => {
      const code = QRCodeUtils.generateRandomCode(8);
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[A-Z0-9]+$/);
    });

    it('should generate different codes on multiple calls', () => {
      const code1 = QRCodeUtils.generateRandomCode(8);
      const code2 = QRCodeUtils.generateRandomCode(8);
      expect(code1).not.toBe(code2);
    });
  });

  describe('validateCodeFormat', () => {
    it('should validate correct format', () => {
      expect(QRCodeUtils.validateCodeFormat('ABC12345')).toBe(true);
      expect(QRCodeUtils.validateCodeFormat('12345678')).toBe(true);
      expect(QRCodeUtils.validateCodeFormat('ABCDEFGH')).toBe(true);
    });

    it('should reject incorrect format', () => {
      expect(QRCodeUtils.validateCodeFormat('abc12345')).toBe(false); // lowercase
      expect(QRCodeUtils.validateCodeFormat('ABC1234')).toBe(false); // too short
      expect(QRCodeUtils.validateCodeFormat('ABC123456')).toBe(false); // too long
      expect(QRCodeUtils.validateCodeFormat('ABC123@#')).toBe(false); // special chars
      expect(QRCodeUtils.validateCodeFormat('')).toBe(false); // empty
    });
  });

  describe('generateFullUrl', () => {
    it('should generate correct URL', () => {
      const url = QRCodeUtils.generateFullUrl('ABC12345');
      expect(url).toBe('https://review.snapreview.ai/ABC12345');
    });

    it('should throw error for invalid code', () => {
      expect(() => QRCodeUtils.generateFullUrl('invalid')).toThrow('Invalid QR code format');
    });
  });

  describe('isCodeUnique', () => {
    it('should return true for unique code', async () => {
      mockDb.queryOne.mockResolvedValue(null);
      
      const isUnique = await QRCodeUtils.isCodeUnique('ABC12345');
      expect(isUnique).toBe(true);
      expect(mockDb.queryOne).toHaveBeenCalledWith(
        'SELECT 1 FROM qr_codes WHERE code = $1 LIMIT 1',
        ['ABC12345']
      );
    });

    it('should return false for existing code', async () => {
      mockDb.queryOne.mockResolvedValue({ exists: true });
      
      const isUnique = await QRCodeUtils.isCodeUnique('ABC12345');
      expect(isUnique).toBe(false);
    });
  });

  describe('generateUniqueCode', () => {
    it('should generate unique code on first attempt', async () => {
      mockDb.queryOne.mockResolvedValue(null); // Code is unique
      
      const code = await QRCodeUtils.generateUniqueCode();
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[A-Z0-9]+$/);
    });

    it('should retry on collision and succeed', async () => {
      mockDb.queryOne
        .mockResolvedValueOnce({ exists: true }) // First code exists
        .mockResolvedValueOnce(null); // Second code is unique
      
      const code = await QRCodeUtils.generateUniqueCode();
      expect(code).toHaveLength(8);
      expect(mockDb.queryOne).toHaveBeenCalledTimes(2);
    });

    it('should throw error after max attempts', async () => {
      mockDb.queryOne.mockResolvedValue({ exists: true }); // All codes exist
      
      await expect(QRCodeUtils.generateUniqueCode()).rejects.toThrow(
        'Failed to generate unique code after 10 attempts'
      );
    });
  });

  describe('generateQRCodeImage', () => {
    beforeEach(() => {
      QRCode.toDataURL.mockResolvedValue('data:image/png;base64,mockdata');
      QRCode.toString.mockResolvedValue('<svg>mock svg</svg>');
    });

    it('should generate PNG image', async () => {
      const image = await QRCodeUtils.generateQRCodeImage(
        'https://review.snapreview.ai/ABC12345',
        { format: 'png' }
      );
      
      expect(image).toBe('data:image/png;base64,mockdata');
      expect(QRCode.toDataURL).toHaveBeenCalledWith(
        'https://review.snapreview.ai/ABC12345',
        expect.objectContaining({
          width: 256,
          margin: 2,
          type: 'image/png',
        })
      );
    });

    it('should generate SVG image', async () => {
      const image = await QRCodeUtils.generateQRCodeImage(
        'https://review.snapreview.ai/ABC12345',
        { format: 'svg' }
      );
      
      expect(image).toBe('<svg>mock svg</svg>');
      expect(QRCode.toString).toHaveBeenCalledWith(
        'https://review.snapreview.ai/ABC12345',
        expect.objectContaining({
          width: 256,
          margin: 2,
          type: 'svg',
        })
      );
    });

    it('should handle generation errors', async () => {
      QRCode.toDataURL.mockRejectedValue(new Error('QR generation failed'));
      
      await expect(
        QRCodeUtils.generateQRCodeImage('https://review.snapreview.ai/ABC12345', { format: 'png' })
      ).rejects.toThrow('Failed to generate QR code image: QR generation failed');
    });
  });

  describe('generateAndStoreQRCode', () => {
    beforeEach(() => {
      // Reset all mocks
      jest.clearAllMocks();
      
      // Mock code uniqueness check (first call)
      mockDb.queryOne.mockResolvedValueOnce(null); // Code is unique
      // Mock database insert (second call)
      mockDb.queryOne.mockResolvedValueOnce({ id: 'qr-id-123' }); // Insert result
      
      QRCode.toDataURL.mockResolvedValue('data:image/png;base64,mockdata');
      QRCode.toString.mockResolvedValue('<svg>mock svg</svg>');
    });

    it('should generate and store QR code', async () => {
      const result = await QRCodeUtils.generateAndStoreQRCode(
        'business-id',
        'https://example.com',
        'user-id'
      );

      expect(result).toMatchObject({
        id: 'qr-id-123',
        code: expect.stringMatching(/^[A-Z0-9]{8}$/),
        url: expect.stringMatching(/^https:\/\/review\.snapreview\.ai\/[A-Z0-9]{8}$/),
        png: 'data:image/png;base64,mockdata',
        svg: '<svg>mock svg</svg>',
      });
    });

    it('should throw error if database insert fails', async () => {
      mockDb.queryOne.mockResolvedValueOnce(null); // Code is unique
      mockDb.queryOne.mockResolvedValueOnce(null); // Insert fails

      await expect(
        QRCodeUtils.generateAndStoreQRCode('business-id', 'https://example.com', 'user-id')
      ).rejects.toThrow('Failed to store QR code in database');
    });
  });

  describe('bulkGenerateQRCodes', () => {
    beforeEach(() => {
      jest.clearAllMocks();
      QRCode.toDataURL.mockResolvedValue('data:image/png;base64,mockdata');
      QRCode.toString.mockResolvedValue('<svg>mock svg</svg>');
    });

    it('should generate multiple QR codes successfully', async () => {
      // Mock successful generation for each QR code
      for (let i = 0; i < 3; i++) {
        mockDb.queryOne.mockResolvedValueOnce(null); // Code is unique
        mockDb.queryOne.mockResolvedValueOnce({ id: `qr-id-${i + 1}` }); // Insert succeeds
      }

      const result = await QRCodeUtils.bulkGenerateQRCodes(
        'business-id',
        'https://example.com',
        3,
        'user-id'
      );

      expect(result.success).toBe(3);
      expect(result.failed).toBe(0);
      expect(result.codes).toHaveLength(3);
      expect(result.errors).toHaveLength(0);
    });

    it('should handle partial failures', async () => {
      // Mock first two calls to succeed, third to fail
      mockDb.queryOne
        .mockResolvedValueOnce(null) // First code unique check
        .mockResolvedValueOnce({ id: 'qr-id-1' }) // First insert
        .mockResolvedValueOnce(null) // Second code unique check
        .mockResolvedValueOnce({ id: 'qr-id-2' }) // Second insert
        .mockResolvedValueOnce(null) // Third code unique check
        .mockResolvedValueOnce(null); // Third insert fails

      const result = await QRCodeUtils.bulkGenerateQRCodes(
        'business-id',
        'https://example.com',
        3,
        'user-id'
      );

      expect(result.success).toBe(2);
      expect(result.failed).toBe(1);
      expect(result.codes).toHaveLength(2);
      expect(result.errors).toHaveLength(1);
    });

    it('should validate quantity limits', async () => {
      await expect(
        QRCodeUtils.bulkGenerateQRCodes('business-id', 'https://example.com', 0, 'user-id')
      ).rejects.toThrow('Quantity must be between 1 and 1000');

      await expect(
        QRCodeUtils.bulkGenerateQRCodes('business-id', 'https://example.com', 1001, 'user-id')
      ).rejects.toThrow('Quantity must be between 1 and 1000');
    });
  });

  describe('validateQRCodeUrl', () => {
    it('should validate correct QR code URLs', () => {
      expect(QRCodeUtils.validateQRCodeUrl('https://review.snapreview.ai/ABC12345')).toBe(true);
      expect(QRCodeUtils.validateQRCodeUrl('https://review.snapreview.ai/12345678')).toBe(true);
    });

    it('should reject invalid URLs', () => {
      expect(QRCodeUtils.validateQRCodeUrl('https://example.com/ABC12345')).toBe(false);
      expect(QRCodeUtils.validateQRCodeUrl('https://review.snapreview.ai/ABC123')).toBe(false);
      expect(QRCodeUtils.validateQRCodeUrl('https://review.snapreview.ai/ABC123456')).toBe(false);
      expect(QRCodeUtils.validateQRCodeUrl('invalid-url')).toBe(false);
    });
  });

  describe('extractCodeFromUrl', () => {
    it('should extract code from valid URL', () => {
      expect(QRCodeUtils.extractCodeFromUrl('https://review.snapreview.ai/ABC12345')).toBe('ABC12345');
    });

    it('should return null for invalid URLs', () => {
      expect(QRCodeUtils.extractCodeFromUrl('https://example.com/ABC12345')).toBe(null);
      expect(QRCodeUtils.extractCodeFromUrl('https://review.snapreview.ai/invalid')).toBe(null);
      expect(QRCodeUtils.extractCodeFromUrl('invalid-url')).toBe(null);
    });
  });
});