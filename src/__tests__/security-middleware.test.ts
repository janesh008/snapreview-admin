import { NextApiRequest, NextApiResponse } from 'next';
import { createMocks } from 'node-mocks-http';
import { SecurityUtils, inputSanitization, xssProtection, securityMiddleware } from '../lib/security';
import { AuditLogger, AuditAction } from '../lib/audit-logger';
import { ApiErrorHandler, ApiException, ValidationException } from '../lib/api-error-handler';
import { RateLimitService } from '../lib/rate-limit';
import { SecurityMiddleware, middleware } from '../lib/middleware';

// Mock the auth module
jest.mock('../lib/auth', () => ({
  withAuth: jest.fn(() => jest.fn((handler: any) => handler)),
  UserRole: {
    SUPER_ADMIN: 'super_admin',
    ADMIN: 'admin',
    ANALYST: 'analyst',
    QR_MANAGER: 'qr_manager',
  },
}));

// Mock the database pool
jest.mock('../lib/db', () => ({
  pool: {
    query: jest.fn(),
  },
}));

// Mock AuditLogger
jest.mock('../lib/audit-logger', () => ({
  AuditLogger: {
    log: jest.fn(),
    logSecurity: jest.fn(),
    logApiError: jest.fn(),
  },
  AuditAction: {
    UNAUTHORIZED_ACCESS: 'unauthorized_access',
    RATE_LIMIT_EXCEEDED: 'rate_limit_exceeded',
    API_ERROR: 'api_error',
  },
  auditLogging: jest.fn(() => jest.fn((handler: any) => handler)),
}));

describe('SecurityUtils', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('sanitizeHtml', () => {
    it('should remove script tags', () => {
      const input = '<script>alert("xss")</script>Hello World';
      const result = SecurityUtils.sanitizeHtml(input);
      expect(result).toBe('Hello World');
    });

    it('should remove all HTML tags', () => {
      const input = '<div><p>Hello <strong>World</strong></p></div>';
      const result = SecurityUtils.sanitizeHtml(input);
      expect(result).toBe('Hello World');
    });

    it('should handle non-string input', () => {
      const result = SecurityUtils.sanitizeHtml(123 as any);
      expect(result).toBe('');
    });
  });

  describe('sanitizeText', () => {
    it('should remove dangerous characters', () => {
      const input = 'Hello\x00World\x01Test';
      const result = SecurityUtils.sanitizeText(input);
      expect(result).toBe('HelloWorldTest');
    });

    it('should remove script tags', () => {
      const input = 'Hello <script>alert("xss")</script> World';
      const result = SecurityUtils.sanitizeText(input);
      expect(result).toBe('Hello  World');
    });

    it('should remove javascript protocol', () => {
      const input = 'javascript:alert("xss")';
      const result = SecurityUtils.sanitizeText(input);
      expect(result).toBe('alert("xss")');
    });

    it('should remove event handlers', () => {
      const input = 'onclick="alert()" onload="malicious()"';
      const result = SecurityUtils.sanitizeText(input);
      expect(result).toBe('');
    });
  });

  describe('sanitizeSqlInput', () => {
    it('should remove SQL injection characters', () => {
      const input = "'; DROP TABLE users; --";
      const result = SecurityUtils.sanitizeSqlInput(input);
      expect(result).toBe(' TABLE users;');
    });

    it('should remove dangerous SQL keywords', () => {
      const input = 'SELECT * FROM users WHERE id = 1';
      const result = SecurityUtils.sanitizeSqlInput(input);
      expect(result).toBe('* FROM users WHERE id = 1');
    });

    it('should remove SQL comments', () => {
      const input = 'test -- comment';
      const result = SecurityUtils.sanitizeSqlInput(input);
      expect(result).toBe('test  comment');
    });
  });

  describe('sanitizeEmail', () => {
    it('should validate and sanitize valid email', () => {
      const input = '  TEST@EXAMPLE.COM  ';
      const result = SecurityUtils.sanitizeEmail(input);
      expect(result).toBe('test@example.com');
    });

    it('should return empty string for invalid email', () => {
      const input = 'invalid-email';
      const result = SecurityUtils.sanitizeEmail(input);
      expect(result).toBe('');
    });

    it('should handle non-string input', () => {
      const result = SecurityUtils.sanitizeEmail(123 as any);
      expect(result).toBe('');
    });
  });

  describe('sanitizeUrl', () => {
    it('should allow valid HTTP URLs', () => {
      const input = 'https://example.com/path';
      const result = SecurityUtils.sanitizeUrl(input);
      expect(result).toBe('https://example.com/path');
    });

    it('should allow relative URLs', () => {
      const input = '/api/users';
      const result = SecurityUtils.sanitizeUrl(input);
      expect(result).toBe('/api/users');
    });

    it('should remove dangerous protocols', () => {
      const input = 'javascript:alert("xss")';
      const result = SecurityUtils.sanitizeUrl(input);
      expect(result).toBe('');
    });

    it('should remove data protocol', () => {
      const input = 'data:text/html,<script>alert("xss")</script>';
      const result = SecurityUtils.sanitizeUrl(input);
      expect(result).toBe('');
    });
  });

  describe('sanitizeFileName', () => {
    it('should remove dangerous characters', () => {
      const input = '../../../etc/passwd';
      const result = SecurityUtils.sanitizeFileName(input);
      expect(result).toBe('etcpasswd');
    });

    it('should allow safe characters', () => {
      const input = 'my-file_name.txt';
      const result = SecurityUtils.sanitizeFileName(input);
      expect(result).toBe('my-file_name.txt');
    });

    it('should remove leading dots', () => {
      const input = '...hidden-file.txt';
      const result = SecurityUtils.sanitizeFileName(input);
      expect(result).toBe('hidden-file.txt');
    });
  });

  describe('sanitizeObject', () => {
    it('should sanitize nested objects', () => {
      const input = {
        name: '<script>alert("xss")</script>John',
        email: '  TEST@EXAMPLE.COM  ',
        nested: {
          value: 'javascript:alert("xss")',
        },
        array: ['<script>test</script>', 'safe value'],
      };

      const result = SecurityUtils.sanitizeObject(input);
      
      expect(result.name).toBe('John');
      expect(result.nested.value).toBe('alert("xss")');
      expect(result.array[0]).toBe('test');
      expect(result.array[1]).toBe('safe value');
    });

    it('should handle null and undefined', () => {
      expect(SecurityUtils.sanitizeObject(null)).toBe(null);
      expect(SecurityUtils.sanitizeObject(undefined)).toBe(undefined);
    });

    it('should handle primitive types', () => {
      expect(SecurityUtils.sanitizeObject('test')).toBe('test');
      expect(SecurityUtils.sanitizeObject(123)).toBe(123);
      expect(SecurityUtils.sanitizeObject(true)).toBe(true);
    });
  });

  describe('getClientIp', () => {
    it('should extract IP from x-forwarded-for header', () => {
      const { req } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          'x-forwarded-for': '192.168.1.1, 10.0.0.1',
        },
      });

      const ip = SecurityUtils.getClientIp(req);
      expect(ip).toBe('192.168.1.1');
    });

    it('should extract IP from x-real-ip header', () => {
      const { req } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          'x-real-ip': '192.168.1.2',
        },
      });

      const ip = SecurityUtils.getClientIp(req);
      expect(ip).toBe('192.168.1.2');
    });

    it('should return unknown for invalid IP', () => {
      const { req } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          'x-forwarded-for': 'invalid-ip',
        },
      });

      const ip = SecurityUtils.getClientIp(req);
      expect(ip).toBe('unknown');
    });
  });
});

describe('Input Sanitization Middleware', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should sanitize request body', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const middleware = inputSanitization()(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      body: {
        name: '<script>alert("xss")</script>John',
        email: 'test@example.com',
      },
    });

    await middleware(req, res);

    expect(handler).toHaveBeenCalled();
    expect(req.body.name).toBe('John');
    expect(req.body.email).toBe('test@example.com');
  });

  it('should sanitize query parameters', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const middleware = inputSanitization()(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'GET',
      query: {
        search: '<script>alert("xss")</script>test',
        page: '1',
      },
    });

    await middleware(req, res);

    expect(handler).toHaveBeenCalled();
    expect(req.query.search).toBe('test');
    expect(req.query.page).toBe('1');
  });

  it('should handle middleware errors', async () => {
    const handler = jest.fn().mockRejectedValue(new Error('Handler error'));
    const middleware = inputSanitization()(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      body: { test: 'value' },
    });

    await middleware(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(JSON.parse(res._getData())).toMatchObject({
      success: false,
      error: 'Internal server error',
    });
  });
});

describe('XSS Protection Middleware', () => {
  it('should set security headers', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const middleware = xssProtection()(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'GET',
    });

    await middleware(req, res);

    expect(handler).toHaveBeenCalled();
    expect(res.getHeader('X-Content-Type-Options')).toBe('nosniff');
    expect(res.getHeader('X-Frame-Options')).toBe('DENY');
    expect(res.getHeader('X-XSS-Protection')).toBe('1; mode=block');
    expect(res.getHeader('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(res.getHeader('Content-Security-Policy')).toContain("default-src 'self'");
  });
});

describe('Security Middleware', () => {
  it('should apply both input sanitization and XSS protection', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const middleware = securityMiddleware()(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      body: {
        name: '<script>alert("xss")</script>John',
      },
    });

    await middleware(req, res);

    expect(handler).toHaveBeenCalled();
    expect(req.body.name).toBe('John');
    expect(res.getHeader('X-XSS-Protection')).toBe('1; mode=block');
  });
});

describe('API Error Handler', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('handleError', () => {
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

    it('should handle ValidationException', () => {
      const error = new ValidationException('Validation failed', { field: 'email' });
      const result = ApiErrorHandler.handleError(error);

      expect(result).toMatchObject({
        success: false,
        error: 'ValidationException',
        message: 'Validation failed',
        code: 422,
        details: { field: 'email' },
      });
    });

    it('should handle Zod validation errors', () => {
      const error = {
        name: 'ZodError',
        errors: [{ path: ['email'], message: 'Invalid email' }],
      };
      const result = ApiErrorHandler.handleError(error);

      expect(result).toMatchObject({
        success: false,
        error: 'ValidationError',
        message: 'Request validation failed',
        code: 422,
      });
    });

    it('should handle database constraint violations', () => {
      const error = {
        code: '23505',
        constraint: 'users_email_unique',
      };
      const result = ApiErrorHandler.handleError(error);

      expect(result).toMatchObject({
        success: false,
        error: 'ConflictError',
        message: 'Resource already exists',
        code: 409,
      });
    });

    it('should handle unknown errors', () => {
      const error = new Error('Unknown error');
      const result = ApiErrorHandler.handleError(error);

      expect(result).toMatchObject({
        success: false,
        error: 'InternalServerError',
        message: 'An unexpected error occurred',
        code: 500,
      });
    });
  });

  describe('sendError', () => {
    it('should send error response and log audit', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        url: '/api/test',
      });

      const error = new ApiException('Test error', 400);
      await ApiErrorHandler.sendError(res, error, req, 'user123', 'req123');

      expect(res._getStatusCode()).toBe(400);
      expect(JSON.parse(res._getData())).toMatchObject({
        success: false,
        error: 'ApiException',
        message: 'Test error',
        code: 400,
        request_id: 'req123',
      });

      expect(AuditLogger.logApiError).toHaveBeenCalledWith(
        req,
        error,
        'user123',
        expect.objectContaining({
          request_id: 'req123',
          error_code: 400,
          error_type: 'ApiException',
        })
      );
    });
  });

  describe('sendSuccess', () => {
    it('should send success response', () => {
      const { res } = createMocks<NextApiRequest, NextApiResponse>();

      const data = { id: 1, name: 'Test' };
      ApiErrorHandler.sendSuccess(res, data, 'Success message', 'req123');

      expect(res._getStatusCode()).toBe(200);
      expect(JSON.parse(res._getData())).toMatchObject({
        success: true,
        data,
        message: 'Success message',
        request_id: 'req123',
      });
    });
  });
});

describe('Middleware Builder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    RateLimitService.resetStore();
  });

  it('should build custom middleware', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    
    const customMiddleware = middleware()
      .withErrorHandling()
      .withSecurity()
      .withMethods(['POST'])
      .withContentType('application/json')
      .build();

    const wrappedHandler = customMiddleware(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: {
        name: '<script>alert("xss")</script>John',
      },
    });

    await wrappedHandler(req, res);

    expect(handler).toHaveBeenCalled();
    expect(req.body.name).toBe('John');
    expect(res.getHeader('X-XSS-Protection')).toBe('1; mode=block');
  });

  it('should reject invalid methods', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    
    const customMiddleware = middleware()
      .withErrorHandling()
      .withMethods(['POST'])
      .build();

    const wrappedHandler = customMiddleware(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'GET',
    });

    await wrappedHandler(req, res);

    expect(handler).not.toHaveBeenCalled();
    expect(res._getStatusCode()).toBe(405);
    expect(res.getHeader('Allow')).toBe('POST');
  });

  it('should validate content type', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    
    const customMiddleware = middleware()
      .withErrorHandling()
      .withContentType('application/json')
      .build();

    const wrappedHandler = customMiddleware(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      headers: {
        'content-type': 'text/plain',
      },
    });

    await wrappedHandler(req, res);

    expect(handler).not.toHaveBeenCalled();
    expect(res._getStatusCode()).toBe(422);
  });

  it('should validate request size', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    
    const customMiddleware = middleware()
      .withErrorHandling()
      .withMaxSize(100) // 100 bytes
      .build();

    const wrappedHandler = customMiddleware(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
      headers: {
        'content-length': '1000', // 1000 bytes
      },
    });

    await wrappedHandler(req, res);

    expect(handler).not.toHaveBeenCalled();
    expect(res._getStatusCode()).toBe(422);
  });
});

describe('Security Middleware Presets', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    RateLimitService.resetStore();
  });

  it('should apply basic security middleware', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const middleware = SecurityMiddleware.basic()(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'GET',
    });

    await middleware(req, res);

    expect(handler).toHaveBeenCalled();
    expect(res.getHeader('X-XSS-Protection')).toBe('1; mode=block');
    expect(res.getHeader('X-RateLimit-Limit')).toBeDefined();
  });

  it('should apply public endpoint middleware', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const middleware = SecurityMiddleware.public()(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'GET',
    });

    await middleware(req, res);

    expect(handler).toHaveBeenCalled();
    expect(res.getHeader('X-RateLimit-Limit')).toBe('200');
  });

  it('should reject non-GET methods for public endpoints', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const middleware = SecurityMiddleware.public()(handler);

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: 'POST',
    });

    await middleware(req, res);

    expect(handler).not.toHaveBeenCalled();
    expect(res._getStatusCode()).toBe(405);
  });
});