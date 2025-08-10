import { NextApiRequest, NextApiResponse } from 'next';

// In-memory store for rate limiting (in production, use Redis)
interface RateLimitEntry {
  count: number;
  resetTime: number;
}

let rateLimitStore = new Map<string, RateLimitEntry>();

// Rate limit configuration
export interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Maximum requests per window
  keyGenerator?: (req: NextApiRequest) => string; // Custom key generator
  skipSuccessfulRequests?: boolean; // Don't count successful requests
  skipFailedRequests?: boolean; // Don't count failed requests
}

// Default configurations for different endpoints
export const RATE_LIMIT_CONFIGS = {
  // Authentication endpoints
  AUTH_LOGIN: {
    windowMs: 15 * 60 * 1000, // 15 minutes
    maxRequests: 5, // 5 attempts per 15 minutes
  },
  AUTH_REGISTER: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 3, // 3 registrations per hour
  },
  
  // API endpoints
  API_DEFAULT: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 100, // 100 requests per minute
  },
  API_BULK_OPERATIONS: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 10, // 10 bulk operations per minute
  },
  API_EXPORT: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxRequests: 20, // 20 exports per hour
  },
};

// Rate limiting service
export class RateLimitService {
  // Clean up expired entries
  static cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of Array.from(rateLimitStore.entries())) {
      if (now > entry.resetTime) {
        rateLimitStore.delete(key);
      }
    }
  }

  // Clear all entries (for testing)
  static clearStore(): void {
    rateLimitStore.clear();
  }

  // Reset store (for testing)
  static resetStore(): void {
    rateLimitStore = new Map<string, RateLimitEntry>();
  }

  // Check if request should be rate limited
  static checkRateLimit(
    key: string,
    config: RateLimitConfig
  ): {
    allowed: boolean;
    limit: number;
    remaining: number;
    resetTime: number;
    retryAfter?: number;
  } {
    this.cleanup();

    const now = Date.now();
    const resetTime = now + config.windowMs;
    
    const entry = rateLimitStore.get(key);
    
    if (!entry || now > entry.resetTime) {
      // First request or window expired
      rateLimitStore.set(key, {
        count: 1,
        resetTime,
      });
      
      return {
        allowed: true,
        limit: config.maxRequests,
        remaining: config.maxRequests - 1,
        resetTime,
      };
    }

    // Increment count
    entry.count++;
    rateLimitStore.set(key, entry);

    const remaining = Math.max(0, config.maxRequests - entry.count);
    const allowed = entry.count <= config.maxRequests;

    return {
      allowed,
      limit: config.maxRequests,
      remaining,
      resetTime: entry.resetTime,
      retryAfter: allowed ? undefined : Math.ceil((entry.resetTime - now) / 1000),
    };
  }

  // Generate default key from request
  static generateKey(req: NextApiRequest, prefix: string = 'default'): string {
    // Use IP address as the primary identifier
    const ip = req.socket.remoteAddress || 
               req.headers['x-forwarded-for'] as string ||
               req.headers['x-real-ip'] as string ||
               'unknown';
    
    // Include user agent for additional uniqueness
    const userAgent = req.headers['user-agent'] || 'unknown';
    const userAgentHash = this.simpleHash(userAgent);
    
    return `${prefix}:${ip}:${userAgentHash}`;
  }

  // Generate user-specific key
  static generateUserKey(userId: string, prefix: string = 'user'): string {
    return `${prefix}:${userId}`;
  }

  // Simple hash function for user agent
  private static simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash).toString(36);
  }
}

// Rate limiting middleware
export function rateLimit(config: RateLimitConfig) {
  return function (
    handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      try {
        // Generate rate limit key
        const key = config.keyGenerator 
          ? config.keyGenerator(req)
          : RateLimitService.generateKey(req, req.url || 'api');

        // Check rate limit
        const result = RateLimitService.checkRateLimit(key, config);

        // Set rate limit headers
        res.setHeader('X-RateLimit-Limit', result.limit);
        res.setHeader('X-RateLimit-Remaining', result.remaining);
        res.setHeader('X-RateLimit-Reset', new Date(result.resetTime).toISOString());

        if (!result.allowed) {
          if (result.retryAfter) {
            res.setHeader('Retry-After', result.retryAfter);
          }
          
          return res.status(429).json({
            success: false,
            error: 'Too many requests',
            message: `Rate limit exceeded. Try again in ${result.retryAfter} seconds.`,
            rate_limit: {
              limit: result.limit,
              remaining: result.remaining,
              reset: new Date(result.resetTime).toISOString(),
              retryAfter: result.retryAfter,
            },
          });
        }

        return handler(req, res);
      } catch (error) {
        console.error('Rate limiting error:', error);
        // Continue with request if rate limiting fails
        return handler(req, res);
      }
    };
  };
}

// Predefined rate limit middleware
export const authRateLimit = rateLimit(RATE_LIMIT_CONFIGS.AUTH_LOGIN);
export const registerRateLimit = rateLimit(RATE_LIMIT_CONFIGS.AUTH_REGISTER);
export const apiRateLimit = rateLimit(RATE_LIMIT_CONFIGS.API_DEFAULT);
export const bulkOperationRateLimit = rateLimit(RATE_LIMIT_CONFIGS.API_BULK_OPERATIONS);
export const exportRateLimit = rateLimit(RATE_LIMIT_CONFIGS.API_EXPORT);

// User-specific rate limiting
export function userRateLimit(config: RateLimitConfig) {
  return function (
    handler: (req: NextApiRequest & { user?: any }, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest & { user?: any }, res: NextApiResponse) => {
      try {
        // Generate user-specific key if user is authenticated
        const key = req.user 
          ? RateLimitService.generateUserKey(req.user.id, req.url || 'api')
          : RateLimitService.generateKey(req, req.url || 'api');

        // Check rate limit
        const result = RateLimitService.checkRateLimit(key, config);

        // Set rate limit headers
        res.setHeader('X-RateLimit-Limit', result.limit);
        res.setHeader('X-RateLimit-Remaining', result.remaining);
        res.setHeader('X-RateLimit-Reset', new Date(result.resetTime).toISOString());

        if (!result.allowed) {
          if (result.retryAfter) {
            res.setHeader('Retry-After', result.retryAfter);
          }
          
          return res.status(429).json({
            success: false,
            error: 'Too many requests',
            message: `Rate limit exceeded. Try again in ${result.retryAfter} seconds.`,
            rate_limit: {
              limit: result.limit,
              remaining: result.remaining,
              reset: new Date(result.resetTime).toISOString(),
              retryAfter: result.retryAfter,
            },
          });
        }

        return handler(req, res);
      } catch (error) {
        console.error('User rate limiting error:', error);
        // Continue with request if rate limiting fails
        return handler(req, res);
      }
    };
  };
}