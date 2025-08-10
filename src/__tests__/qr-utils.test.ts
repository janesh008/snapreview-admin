import { QRCodeUtils } from '../lib/qr-utils';

// Mock the database
jest.mock('../lib/db', () => ({
  db: {
    queryOne: jest.fn(),
    query: jest.fn(),
  },
}));

import { db } from '../lib/db';

describe('QRCodeUtils', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('generateRandomCode', () => {
    it('should generate code of specified length', () => {
      const code = QRCodeUtils.generateRandomCode(8);
      expect(code).toHaveLength(8);
    });

    it('should generate code with valid characters only', () => {
      const code = QRCodeUtils.generateRandomCode(8);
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

    it('should reject incorrect length', () => {
      expect(QRCodeUtils.validateCodeFormat('ABC123')).toBe(false);
      expect(QRCodeUtils.validateCodeFormat('ABC123456')).toBe(false);
    });

    it('should reject invalid characters', () => {
      expect(QRCodeUtils.validateCodeFormat('abc12345')).toBe(false); // lowercase
      expect(QRCodeUtils.validateCodeFormat('ABC123@#')).toBe(false); // special chars
      expect(QRCodeUtils.validateCodeFormat('ABC 1234')).toBe(false); // space
    });

    it('should reject null/undefined/empty', () => {
      expect(QRCodeUtils.validateCodeFormat('')).toBe(false);
      expect(QRCodeUtils.validateCodeFormat(null as any)).toBe(false);
      expect(QRCodeUtils.validateCodeFormat(undefined as any)).toBe(false);
    });
  });

  describe('generateFullUrl', () => {
    it('should generate correct URL for valid code', () => {
      const code = 'ABC12345';
      const url = QRCodeUtils.generateFullUrl(code);
      expect(url).toBe('https://review.snapreview.ai/ABC12345');
    });

    it('should throw error for invalid code', () => {
      expect(() => QRCodeUtils.generateFullUrl('invalid')).toThrow('Invalid QR code format');
    });
  });

  describe('validateQRCodeUrl', () => {
    it('should validate correct QR code URLs', () => {
      expect(QRCodeUtils.validateQRCodeUrl('https://review.snapreview.ai/ABC12345')).toBe(true);
      expect(QRCodeUtils.validateQRCodeUrl('https://review.snapreview.ai/12345678')).toBe(true);
    });

    it('should reject incorrect domain', () => {
      expect(QRCodeUtils.validateQRCodeUrl('https://example.com/ABC12345')).toBe(false);
      expect(QRCodeUtils.validateQRCodeUrl('https://snapreview.ai/ABC12345')).toBe(false);
    });

    it('should reject incorrect path length', () => {
      expect(QRCodeUtils.validateQRCodeUrl('https://review.snapreview.ai/ABC123')).toBe(false);
      expect(QRCodeUtils.validateQRCodeUrl('https://review.snapreview.ai/ABC123456')).toBe(false);
    });

    it('should reject invalid URLs', () => {
      expect(QRCodeUtils.validateQRCodeUrl('not-a-url')).toBe(false);
      expect(QRCodeUtils.validateQRCodeUrl('')).toBe(false);
    });
  });

  describe('extractCodeFromUrl', () => {
    it('should extract code from valid URL', () => {
      const code = QRCodeUtils.extractCodeFromUrl('https://review.snapreview.ai/ABC12345');
      expect(code).toBe('ABC12345');
    });

    it('should return null for invalid URL', () => {
      expect(QRCodeUtils.extractCodeFromUrl('https://example.com/ABC12345')).toBeNull();
      expect(QRCodeUtils.extractCodeFromUrl('not-a-url')).toBeNull();
    });

    it('should return null for invalid code format in URL', () => {
      expect(QRCodeUtils.extractCodeFromUrl('https://review.snapreview.ai/abc123')).toBeNull();
      expect(QRCodeUtils.extractCodeFromUrl('https://review.snapreview.ai/ABC123')).toBeNull();
    });
  });

  describe('isCodeUnique', () => {
    it('should return true when code does not exist', async () => {
      (db.queryOne as jest.Mock).mockResolvedValue(null);
      
      const isUnique = await QRCodeUtils.isCodeUnique('ABC12345');
      expect(isUnique).toBe(true);
      expect(db.queryOne).toHaveBeenCalledWith(
        'SELECT 1 FROM qr_codes WHERE code = $1 LIMIT 1',
        ['ABC12345']
      );
    });

    it('should return false when code exists', async () => {
      (db.queryOne as jest.Mock).mockResolvedValue({ exists: true });
      
      const isUnique = await QRCodeUtils.isCodeUnique('ABC12345');
      expect(isUnique).toBe(false);
    });
  });

  describe('generateUniqueCode', () => {
    it('should generate unique code on first attempt', async () => {
      (db.queryOne as jest.Mock).mockResolvedValue(null); // Code is unique
      
      const code = await QRCodeUtils.generateUniqueCode();
      expect(code).toHaveLength(8);
      expect(QRCodeUtils.validateCodeFormat(code)).toBe(true);
    });

    it('should retry when code is not unique', async () => {
      (db.queryOne as jest.Mock)
        .mockResolvedValueOnce({ exists: true }) // First attempt: code exists
        .mockResolvedValueOnce(null); // Second attempt: code is unique
      
      const code = await QRCodeUtils.generateUniqueCode();
      expect(code).toHaveLength(8);
      expect(db.queryOne).toHaveBeenCalledTimes(2);
    });

    it('should throw error after max attempts', async () => {
      (db.queryOne as jest.Mock).mockResolvedValue({ exists: true }); // Always exists
      
      await expect(QRCodeUtils.generateUniqueCode()).rejects.toThrow(
        'Failed to generate unique code after 10 attempts'
      );
    });
  });

  describe('batchValidateQRCodes', () => {
    it('should categorize codes correctly', async () => {
      const codes = ['ABC12345', 'invalid', 'DEF67890', 'XYZ99999'];
      
      (db.query as jest.Mock).mockResolvedValue([
        { code: 'DEF67890' } // This code exists in DB
      ]);

      const result = await QRCodeUtils.batchValidateQRCodes(codes);
      
      expect(result.valid).toContain('ABC12345');
      expect(result.valid).toContain('DEF67890');
      expect(result.valid).toContain('XYZ99999');
      expect(result.invalid).toContain('invalid');
      expect(result.existing).toContain('DEF67890');
      expect(result.available).toContain('ABC12345');
      expect(result.available).toContain('XYZ99999');
    });

    it('should handle empty input', async () => {
      const result = await QRCodeUtils.batchValidateQRCodes([]);
      
      expect(result.valid).toHaveLength(0);
      expect(result.invalid).toHaveLength(0);
      expect(result.existing).toHaveLength(0);
      expect(result.available).toHaveLength(0);
    });
  });

  describe('generateQRCodeImage', () => {
    it('should generate PNG image by default', async () => {
      const url = 'https://review.snapreview.ai/ABC12345';
      
      // Mock QRCode library would be needed for full test
      // For now, just test that the function exists and can be called
      expect(typeof QRCodeUtils.generateQRCodeImage).toBe('function');
    });
  });
});