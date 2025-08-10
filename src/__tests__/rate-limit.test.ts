import { RateLimitService, RATE_LIMIT_CONFIGS } from '../lib/rate-limit';
import { NextApiRequest } from 'next';

// Mock request object
const createMockRequest = (overrides: Partial<NextApiRequest> = {}): NextApiRequest => ({
  method: 'GET',
  url: '/api/test',
  headers: {
    'user-agent': 'test-agent',
    'x-forwarded-for': '127.0.0.1',
  },
  socket: {
    remoteAddress: '127.0.0.1',
  } as any,
  ...overrides,
} as NextApiRequest);

describe('RateLimitService', () => {
  beforeEach(() => {
    // Clear the rate limit store before each test
    RateLimitService.clearStore();
  });

  describe('generateKey', () => {
    it('should generate consistent key for same request', () => {
      const req = createMockRequest();
      const key1 = RateLimitService.generateKey(req, 'test');
      const key2 = RateLimitService.generateKey(req, 'test');
      
      expect(key1).toBe(key2);
      expect(key1).toContain('test:');
      expect(key1).toContain('127.0.0.1');
    });

    it('should generate different keys for different IPs', () => {
      const req1 = createMockRequest({ socket: { remoteAddress: '127.0.0.1' } as any });
      const req2 = createMockRequest({ socket: { remoteAddress: '192.168.1.1' } as any });
      
      const key1 = RateLimitService.generateKey(req1, 'test');
      const key2 = RateLimitService.generateKey(req2, 'test');
      
      expect(key1).not.toBe(key2);
    });

    it('should handle missing IP address', () => {
      const req = createMockRequest({ 
        socket: {} as any,
        headers: {}
      });
      
      const key = RateLimitService.generateKey(req, 'test');
      
      expect(key).toContain('test:unknown:');
    });
  });

  describe('generateUserKey', () => {
    it('should generate user-specific key', () => {
      const key = RateLimitService.generateUserKey('user-123', 'api');
      
      expect(key).toBe('api:user-123');
    });
  });

  describe('checkRateLimit', () => {
    it('should allow first request', () => {
      const config = RATE_LIMIT_CONFIGS.API_DEFAULT;
      const result = RateLimitService.checkRateLimit('test-key', config);
      
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(config.maxRequests - 1);
      expect(result.limit).toBe(config.maxRequests);
    });

    it('should track multiple requests', () => {
      const config = { windowMs: 60000, maxRequests: 3 };
      
      // First request
      const result1 = RateLimitService.checkRateLimit('test-key', config);
      expect(result1.allowed).toBe(true);
      expect(result1.remaining).toBe(2);
      
      // Second request
      const result2 = RateLimitService.checkRateLimit('test-key', config);
      expect(result2.allowed).toBe(true);
      expect(result2.remaining).toBe(1);
      
      // Third request
      const result3 = RateLimitService.checkRateLimit('test-key', config);
      expect(result3.allowed).toBe(true);
      expect(result3.remaining).toBe(0);
      
      // Fourth request should be blocked
      const result4 = RateLimitService.checkRateLimit('test-key', config);
      expect(result4.allowed).toBe(false);
      expect(result4.remaining).toBe(0);
      expect(result4.retryAfter).toBeGreaterThan(0);
    });

    it('should reset after window expires', async () => {
      const config = { windowMs: 100, maxRequests: 1 }; // 100ms window
      
      // First request should be allowed
      const result1 = RateLimitService.checkRateLimit('test-key', config);
      expect(result1.allowed).toBe(true);
      
      // Second request should be blocked
      const result2 = RateLimitService.checkRateLimit('test-key', config);
      expect(result2.allowed).toBe(false);
      
      // Wait for window to expire
      await new Promise(resolve => setTimeout(resolve, 150));
      
      // Third request should be allowed again
      const result3 = RateLimitService.checkRateLimit('test-key', config);
      expect(result3.allowed).toBe(true);
    });

    it('should handle different keys independently', () => {
      const config = { windowMs: 60000, maxRequests: 1 };
      
      // First key
      const result1 = RateLimitService.checkRateLimit('key-1', config);
      expect(result1.allowed).toBe(true);
      
      const result2 = RateLimitService.checkRateLimit('key-1', config);
      expect(result2.allowed).toBe(false);
      
      // Second key should still be allowed
      const result3 = RateLimitService.checkRateLimit('key-2', config);
      expect(result3.allowed).toBe(true);
    });
  });

  describe('cleanup', () => {
    it('should remove expired entries', async () => {
      const config = { windowMs: 50, maxRequests: 1 };
      
      // Create an entry
      RateLimitService.checkRateLimit('test-key', config);
      
      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 100));
      
      // Cleanup should remove expired entries
      RateLimitService.cleanup();
      
      // New request should be allowed (as if first request)
      const result = RateLimitService.checkRateLimit('test-key', config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(0); // maxRequests - 1
    });
  });
});

describe('RATE_LIMIT_CONFIGS', () => {
  it('should have all required configurations', () => {
    expect(RATE_LIMIT_CONFIGS.AUTH_LOGIN).toBeDefined();
    expect(RATE_LIMIT_CONFIGS.AUTH_REGISTER).toBeDefined();
    expect(RATE_LIMIT_CONFIGS.API_DEFAULT).toBeDefined();
    expect(RATE_LIMIT_CONFIGS.API_BULK_OPERATIONS).toBeDefined();
    expect(RATE_LIMIT_CONFIGS.API_EXPORT).toBeDefined();
  });

  it('should have stricter limits for auth endpoints', () => {
    expect(RATE_LIMIT_CONFIGS.AUTH_LOGIN.maxRequests).toBeLessThan(
      RATE_LIMIT_CONFIGS.API_DEFAULT.maxRequests
    );
    
    expect(RATE_LIMIT_CONFIGS.AUTH_REGISTER.maxRequests).toBeLessThan(
      RATE_LIMIT_CONFIGS.API_DEFAULT.maxRequests
    );
  });

  it('should have appropriate window sizes', () => {
    expect(RATE_LIMIT_CONFIGS.AUTH_LOGIN.windowMs).toBeGreaterThan(0);
    expect(RATE_LIMIT_CONFIGS.API_DEFAULT.windowMs).toBeGreaterThan(0);
    expect(RATE_LIMIT_CONFIGS.API_BULK_OPERATIONS.windowMs).toBeGreaterThan(0);
  });
});