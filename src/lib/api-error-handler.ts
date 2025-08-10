import { NextApiRequest, NextApiResponse } from 'next';
import { AuditLogger, AuditAction } from './audit-logger';
import { SecurityUtils } from './security';

// Standard API error codes
export enum ApiErrorCode {
  // Client errors (4xx)
  BAD_REQUEST = 400,
  UNAUTHORIZED = 401,
  FORBIDDEN = 403,
  NOT_FOUND = 404,
  METHOD_NOT_ALLOWED = 405,
  CONFLICT = 409,
  VALIDATION_ERROR = 422,
  RATE_LIMIT_EXCEEDED = 429,
  
  // Server errors (5xx)
  INTERNAL_SERVER_ERROR = 500,
  NOT_IMPLEMENTED = 501,
  BAD_GATEWAY = 502,
  SERVICE_UNAVAILABLE = 503,
  GATEWAY_TIMEOUT = 504,
}

// Standard API error interface
export interface ApiError {
  success: false;
  error: string;
  message: string;
  code: number;
  details?: any;
  timestamp: string;
  request_id?: string;
}

// Standard API success response interface
export interface ApiSuccess<T = any> {
  success: true;
  data: T;
  message?: string;
  timestamp: string;
  request_id?: string;
}

// API response type
export type ApiResponse<T = any> = ApiSuccess<T> | ApiError;

// Custom error classes
export class ApiException extends Error {
  public code: number;
  public details?: any;
  
  constructor(message: string, code: number = ApiErrorCode.INTERNAL_SERVER_ERROR, details?: any) {
    super(message);
    this.name = 'ApiException';
    this.code = code;
    this.details = details;
  }
}

export class ValidationException extends ApiException {
  constructor(message: string, details?: any) {
    super(message, ApiErrorCode.VALIDATION_ERROR, details);
    this.name = 'ValidationException';
  }
}

export class UnauthorizedException extends ApiException {
  constructor(message: string = 'Unauthorized access') {
    super(message, ApiErrorCode.UNAUTHORIZED);
    this.name = 'UnauthorizedException';
  }
}

export class ForbiddenException extends ApiException {
  constructor(message: string = 'Access forbidden') {
    super(message, ApiErrorCode.FORBIDDEN);
    this.name = 'ForbiddenException';
  }
}

export class NotFoundException extends ApiException {
  constructor(message: string = 'Resource not found') {
    super(message, ApiErrorCode.NOT_FOUND);
    this.name = 'NotFoundException';
  }
}

export class ConflictException extends ApiException {
  constructor(message: string = 'Resource conflict') {
    super(message, ApiErrorCode.CONFLICT);
    this.name = 'ConflictException';
  }
}

export class RateLimitException extends ApiException {
  constructor(message: string = 'Rate limit exceeded', retryAfter?: number) {
    super(message, ApiErrorCode.RATE_LIMIT_EXCEEDED, { retryAfter });
    this.name = 'RateLimitException';
  }
}

// Error handler service
export class ApiErrorHandler {
  /**
   * Generate a unique request ID
   */
  static generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Create standardized success response
   */
  static success<T>(data: T, message?: string, requestId?: string): ApiSuccess<T> {
    return {
      success: true,
      data,
      message,
      timestamp: new Date().toISOString(),
      request_id: requestId,
    };
  }

  /**
   * Create standardized error response
   */
  static error(
    error: string,
    message: string,
    code: number = ApiErrorCode.INTERNAL_SERVER_ERROR,
    details?: any,
    requestId?: string
  ): ApiError {
    return {
      success: false,
      error,
      message,
      code,
      details,
      timestamp: new Date().toISOString(),
      request_id: requestId,
    };
  }

  /**
   * Handle different types of errors and return appropriate response
   */
  static handleError(error: any, requestId?: string): ApiError {
    // Handle custom API exceptions
    if (error instanceof ApiException) {
      return this.error(
        error.name,
        error.message,
        error.code,
        error.details,
        requestId
      );
    }

    // Handle validation errors (from Zod or other validators)
    if (error.name === 'ZodError' || error.name === 'ValidationError') {
      return this.error(
        'ValidationError',
        'Request validation failed',
        ApiErrorCode.VALIDATION_ERROR,
        {
          validation_errors: error.errors || error.details || error.message,
        },
        requestId
      );
    }

    // Handle database errors
    if (error.code && error.code.startsWith('23')) { // PostgreSQL constraint violations
      if (error.code === '23505') { // Unique constraint violation
        return this.error(
          'ConflictError',
          'Resource already exists',
          ApiErrorCode.CONFLICT,
          { constraint: error.constraint },
          requestId
        );
      }
      
      if (error.code === '23503') { // Foreign key constraint violation
        return this.error(
          'ValidationError',
          'Invalid reference to related resource',
          ApiErrorCode.VALIDATION_ERROR,
          { constraint: error.constraint },
          requestId
        );
      }
    }

    // Handle network/connection errors
    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return this.error(
        'ServiceUnavailable',
        'External service unavailable',
        ApiErrorCode.SERVICE_UNAVAILABLE,
        { error_code: error.code },
        requestId
      );
    }

    // Handle timeout errors
    if (error.code === 'ETIMEDOUT' || error.message?.includes('timeout')) {
      return this.error(
        'GatewayTimeout',
        'Request timeout',
        ApiErrorCode.GATEWAY_TIMEOUT,
        { timeout: true },
        requestId
      );
    }

    // Default to internal server error
    return this.error(
      'InternalServerError',
      'An unexpected error occurred',
      ApiErrorCode.INTERNAL_SERVER_ERROR,
      {
        error_type: error.name || 'Unknown',
        // Only include error message in development
        ...(process.env.NODE_ENV === 'development' && {
          error_message: error.message,
          error_stack: error.stack,
        }),
      },
      requestId
    );
  }

  /**
   * Send error response with proper logging
   */
  static async sendError(
    res: NextApiResponse,
    error: any,
    req?: NextApiRequest,
    userId?: string,
    requestId?: string
  ): Promise<void> {
    const errorResponse = this.handleError(error, requestId);
    
    // Log the error for audit purposes
    if (req) {
      await AuditLogger.logApiError(req, error, userId, {
        request_id: requestId,
        error_code: errorResponse.code,
        error_type: errorResponse.error,
      });
    }

    // Set appropriate headers
    res.setHeader('Content-Type', 'application/json');
    
    // Add retry-after header for rate limit errors
    if (error instanceof RateLimitException && error.details?.retryAfter) {
      res.setHeader('Retry-After', error.details.retryAfter);
    }

    res.status(errorResponse.code).json(errorResponse);
  }

  /**
   * Send success response
   */
  static sendSuccess<T>(
    res: NextApiResponse,
    data: T,
    message?: string,
    requestId?: string
  ): void {
    const successResponse = this.success(data, message, requestId);
    res.setHeader('Content-Type', 'application/json');
    res.status(200).json(successResponse);
  }
}

// Error handling middleware
export function errorHandling() {
  return function (
    handler: (req: NextApiRequest & { user?: any; requestId?: string }, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest & { user?: any; requestId?: string }, res: NextApiResponse) => {
      // Generate request ID
      const requestId = ApiErrorHandler.generateRequestId();
      req.requestId = requestId;
      
      // Add request ID to response headers
      res.setHeader('X-Request-ID', requestId);
      
      try {
        await handler(req, res);
      } catch (error) {
        console.error(`API Error [${requestId}]:`, error);
        
        // Send standardized error response
        await ApiErrorHandler.sendError(res, error, req, req.user?.id, requestId);
      }
    };
  };
}

// Method validation middleware
export function methodValidation(allowedMethods: string[]) {
  return function (
    handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      if (!req.method || !allowedMethods.includes(req.method)) {
        const error = new ApiException(
          `Method ${req.method} not allowed. Allowed methods: ${allowedMethods.join(', ')}`,
          ApiErrorCode.METHOD_NOT_ALLOWED
        );
        
        res.setHeader('Allow', allowedMethods.join(', '));
        await ApiErrorHandler.sendError(res, error, req);
        return;
      }
      
      return handler(req, res);
    };
  };
}

// Content type validation middleware
export function contentTypeValidation(requiredContentType: string = 'application/json') {
  return function (
    handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      // Only validate content type for requests with body
      if (['POST', 'PUT', 'PATCH'].includes(req.method || '')) {
        const contentType = req.headers['content-type'];
        
        if (!contentType || !contentType.includes(requiredContentType)) {
          const error = new ValidationException(
            `Invalid content type. Expected: ${requiredContentType}`,
            { received: contentType, expected: requiredContentType }
          );
          
          await ApiErrorHandler.sendError(res, error, req);
          return;
        }
      }
      
      return handler(req, res);
    };
  };
}

// Request size validation middleware
export function requestSizeValidation(maxSizeBytes: number = 1024 * 1024) { // 1MB default
  return function (
    handler: (req: NextApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      const contentLength = req.headers['content-length'];
      
      if (contentLength && parseInt(contentLength) > maxSizeBytes) {
        const error = new ValidationException(
          'Request payload too large',
          { 
            max_size: maxSizeBytes,
            received_size: parseInt(contentLength),
          }
        );
        
        await ApiErrorHandler.sendError(res, error, req);
        return;
      }
      
      return handler(req, res);
    };
  };
}

// Combined API middleware
export function apiMiddleware(options: {
  allowedMethods?: string[];
  requireAuth?: boolean;
  requireContentType?: string;
  maxRequestSize?: number;
} = {}) {
  return function (
    handler: (req: NextApiRequest & { user?: any; requestId?: string }, res: NextApiResponse) => Promise<void>
  ) {
    let middlewareHandler = handler;
    
    // Apply middlewares in reverse order (they wrap each other)
    middlewareHandler = errorHandling()(middlewareHandler);
    
    if (options.maxRequestSize) {
      middlewareHandler = requestSizeValidation(options.maxRequestSize)(middlewareHandler);
    }
    
    if (options.requireContentType) {
      middlewareHandler = contentTypeValidation(options.requireContentType)(middlewareHandler);
    }
    
    if (options.allowedMethods) {
      middlewareHandler = methodValidation(options.allowedMethods)(middlewareHandler);
    }
    
    return middlewareHandler;
  };
}