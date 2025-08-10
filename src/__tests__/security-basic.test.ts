import { SecurityUtils } from '../lib/security';
import { ApiErrorHandler, ApiException } from '../lib/api-error-handler';

describe('Security Basic Tests', () => {
  describe('SecurityUtils', () => {
    it('should sanitize HTML content', () => {
      const input = '<script>alert("xss")</script>Hello World';
      const result = SecurityUtils.sanitizeHtml(input);
      expect(result).toBe('Hello World');
    });

    it('should sanitize text input', () => {
      const input = 'Hello <script>alert("xss")</script> World';
      const result = SecurityUtils.sanitizeText(input);
      expect(result).toBe('Hello  World');
    });

    it('should sanitize SQL input', () => {
      const input = "'; DROP TABLE users; --";
      const result = SecurityUtils.sanitizeSqlInput(input);
      expect(result).toBe('TABLE users');
    });

    it('should validate email addresses', () => {
      expect(SecurityUtils.sanitizeEmail('test@example.com')).toBe('test@example.com');
      expect(SecurityUtils.sanitizeEmail('invalid-email')).toBe('');
    });

    it('should sanitize URLs', () => {
      expect(SecurityUtils.sanitizeUrl('https://example.com')).toBe('https://example.com');
      expect(SecurityUtils.sanitizeUrl('javascript:alert("xss")')).toBe('');
    });

    it('should sanitize file names', () => {
      expect(SecurityUtils.sanitizeFileName('../../../etc/passwd')).toBe('etcpasswd');
      expect(SecurityUtils.sanitizeFileName('safe-file.txt')).toBe('safe-file.txt');
    });

    it('should generate secure tokens', () => {
      const token1 = SecurityUtils.generateSecureToken(16);
      const token2 = SecurityUtils.generateSecureToken(16);
      
      expect(token1).toHaveLength(16);
      expect(token2).toHaveLength(16);
      expect(token1).not.toBe(token2);
    });
  });

  describe('ApiErrorHandler', () => {
    it('should create success response', () => {
      const data = { id: 1, name: 'Test' };
      const response = ApiErrorHandler.success(data, 'Success message', 'req123');
      
      expect(response).toMatchObject({
        success: true,
        data,
        message: 'Success message',
        request_id: 'req123',
      });
      expect(response.timestamp).toBeDefined();
    });

    it('should create error response', () => {
      const response = ApiErrorHandler.error(
        'TestError',
        'Test error message',
        400,
        { detail: 'test' },
        'req123'
      );
      
      expect(response).toMatchObject({
        success: false,
        error: 'TestError',
        message: 'Test error message',
        code: 400,
        details: { detail: 'test' },
        request_id: 'req123',
      });
      expect(response.timestamp).toBeDefined();
    });

    it('should handle ApiException', () => {
      const error = new ApiException('Test error', 400, { test: 'details' });
      const result = ApiErrorHandler.handleError(error, 'req_123');

      expect(result).toMatchObject({
        success: false,
        error: 'ApiException',
        message: 'Test error',
        code: 400,
        details: { test: 'details' },
        request_id: 'req_123',
      });
    });

    it('should generate unique request IDs', () => {
      const id1 = ApiErrorHandler.generateRequestId();
      const id2 = ApiErrorHandler.generateRequestId();
      
      expect(id1).toMatch(/^req_\d+_[a-z0-9]+$/);
      expect(id2).toMatch(/^req_\d+_[a-z0-9]+$/);
      expect(id1).not.toBe(id2);
    });
  });
});