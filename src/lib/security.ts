import { NextApiRequest, NextApiResponse } from 'next';
import DOMPurify from 'isomorphic-dompurify';

// Input sanitization utilities
export class SecurityUtils {
  /**
   * Sanitize HTML content to prevent XSS attacks
   */
  static sanitizeHtml(input: string): string {
    if (typeof input !== 'string') {
      return '';
    }
    return DOMPurify.sanitize(input, {
      ALLOWED_TAGS: [], // No HTML tags allowed
      ALLOWED_ATTR: [],
    });
  }

  /**
   * Sanitize text input by removing potentially dangerous characters
   */
  static sanitizeText(input: string): string {
    if (typeof input !== 'string') {
      return '';
    }
    
    // Remove null bytes, control characters, and potentially dangerous sequences
    return input
      .replace(/\0/g, '') // Remove null bytes
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // Remove control characters
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove script tags
      .replace(/javascript:/gi, '') // Remove javascript: protocol
      .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '') // Remove event handlers with quotes
      .replace(/on\w+\s*=\s*[^"'\s>]+/gi, '') // Remove event handlers without quotes
      .trim();
  }

  /**
   * Sanitize SQL input to prevent SQL injection
   */
  static sanitizeSqlInput(input: string): string {
    if (typeof input !== 'string') {
      return '';
    }
    
    // Remove potentially dangerous SQL characters and keywords
    return input
      .replace(/['";\\]/g, '') // Remove quotes and backslashes
      .replace(/--/g, '') // Remove SQL comments
      .replace(/\/\*/g, '') // Remove SQL block comments start
      .replace(/\*\//g, '') // Remove SQL block comments end
      .replace(/\b(DROP|DELETE|INSERT|UPDATE|CREATE|ALTER|EXEC|EXECUTE|UNION|SELECT)\b/gi, '') // Remove dangerous SQL keywords
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  /**
   * Validate and sanitize email addresses
   */
  static sanitizeEmail(email: string): string {
    if (typeof email !== 'string') {
      return '';
    }
    
    // Basic email sanitization
    const sanitized = email.toLowerCase().trim();
    
    // Simple email validation regex
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    
    return emailRegex.test(sanitized) ? sanitized : '';
  }

  /**
   * Sanitize URL to prevent malicious redirects
   */
  static sanitizeUrl(url: string): string {
    if (typeof url !== 'string') {
      return '';
    }
    
    // Remove dangerous protocols
    const sanitized = url
      .replace(/javascript:/gi, '')
      .replace(/data:/gi, '')
      .replace(/vbscript:/gi, '')
      .trim();
    
    // Only allow http, https, and relative URLs
    if (sanitized.startsWith('http://') || 
        sanitized.startsWith('https://') || 
        sanitized.startsWith('/')) {
      return sanitized;
    }
    
    return '';
  }

  /**
   * Sanitize file names to prevent directory traversal
   */
  static sanitizeFileName(fileName: string): string {
    if (typeof fileName !== 'string') {
      return '';
    }
    
    return fileName
      .replace(/[^a-zA-Z0-9._-]/g, '') // Only allow alphanumeric, dots, underscores, and hyphens
      .replace(/\.\./g, '') // Remove directory traversal attempts
      .replace(/^\.+/, '') // Remove leading dots
      .trim();
  }

  /**
   * Sanitize object recursively
   */
  static sanitizeObject(obj: any): any {
    if (obj === null || obj === undefined) {
      return obj;
    }
    
    if (typeof obj === 'string') {
      return this.sanitizeText(obj);
    }
    
    if (typeof obj === 'number' || typeof obj === 'boolean') {
      return obj;
    }
    
    if (Array.isArray(obj)) {
      return obj.map(item => this.sanitizeObject(item));
    }
    
    if (typeof obj === 'object') {
      const sanitized: any = {};
      for (const [key, value] of Object.entries(obj)) {
        const sanitizedKey = this.sanitizeText(key);
        sanitized[sanitizedKey] = this.sanitizeObject(value);
      }
      return sanitized;
    }
    
    return obj;
  }

  /**
   * Validate IP address format
   */
  static isValidIpAddress(ip: string): boolean {
    if (typeof ip !== 'string') {
      return false;
    }
    
    // IPv4 regex
    const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    
    // IPv6 regex (simplified)
    const ipv6Regex = /^(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
    
    return ipv4Regex.test(ip) || ipv6Regex.test(ip);
  }

  /**
   * Extract and validate IP address from request
   */
  static getClientIp(req: NextApiRequest): string {
    const forwarded = req.headers['x-forwarded-for'] as string;
    const realIp = req.headers['x-real-ip'] as string;
    const remoteAddress = req.socket.remoteAddress;
    
    // Try different headers in order of preference
    const candidates = [
      forwarded?.split(',')[0]?.trim(),
      realIp,
      remoteAddress,
    ].filter(Boolean);
    
    for (const candidate of candidates) {
      if (candidate && this.isValidIpAddress(candidate)) {
        return candidate;
      }
    }
    
    return 'unknown';
  }

  /**
   * Generate secure random string
   */
  static generateSecureToken(length: number = 32): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    
    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    return result;
  }

  /**
   * Hash sensitive data (for logging purposes)
   */
  static hashSensitiveData(data: string): string {
    if (typeof data !== 'string') {
      return '';
    }
    
    // Simple hash for logging (not cryptographically secure)
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
      const char = data.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    
    return Math.abs(hash).toString(36);
  }
}

// Input sanitization middleware
export function inputSanitization() {
  return function (
    handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      try {
        // Sanitize request body
        if (req.body && typeof req.body === 'object') {
          req.body = SecurityUtils.sanitizeObject(req.body);
        }
        
        // Sanitize query parameters
        if (req.query && typeof req.query === 'object') {
          req.query = SecurityUtils.sanitizeObject(req.query);
        }
        
        return handler(req, res);
      } catch (error) {
        console.error('Input sanitization error:', error);
        return res.status(500).json({
          success: false,
          error: 'Internal server error',
          message: 'Request processing failed',
        });
      }
    };
  };
}

// XSS prevention headers middleware
export function xssProtection() {
  return function (
    handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      // Set security headers
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('X-XSS-Protection', '1; mode=block');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('Content-Security-Policy', 
        "default-src 'self'; " +
        "script-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
        "style-src 'self' 'unsafe-inline'; " +
        "img-src 'self' data: https:; " +
        "font-src 'self' data:; " +
        "connect-src 'self'; " +
        "frame-ancestors 'none';"
      );
      
      return handler(req, res);
    };
  };
}

// Combined security middleware
export function securityMiddleware() {
  return function (
    handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return xssProtection()(inputSanitization()(handler));
  };
}