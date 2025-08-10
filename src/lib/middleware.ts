import { NextApiRequest, NextApiResponse } from 'next';
import { rateLimit, userRateLimit, RATE_LIMIT_CONFIGS } from './rate-limit';
import { securityMiddleware } from './security';
import { auditLogging } from './audit-logger';
import { apiMiddleware } from './api-error-handler';
import { withAuth, UserRole } from './auth';

// Middleware composition utility
export type MiddlewareFunction = (
  handler: (req: NextApiRequest & { user?: any; requestId?: string }, res: NextApiResponse) => Promise<void>
) => (req: NextApiRequest & { user?: any; requestId?: string }, res: NextApiResponse) => Promise<void>;

// Wrapper to make auth middleware compatible
function wrapAuthMiddleware(authMiddleware: any): MiddlewareFunction {
  return function (handler) {
    return authMiddleware(handler);
  };
}

// Compose multiple middleware functions
export function composeMiddleware(...middlewares: MiddlewareFunction[]): MiddlewareFunction {
  return function (handler) {
    return middlewares.reduceRight(
      (acc, middleware) => middleware(acc),
      handler
    );
  };
}

// Security middleware configurations
export const SecurityMiddleware = {
  /**
   * Basic API security (rate limiting, input sanitization, error handling)
   */
  basic: () => composeMiddleware(
    apiMiddleware({ allowedMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] }),
    securityMiddleware(),
    rateLimit(RATE_LIMIT_CONFIGS.API_DEFAULT)
  ),

  /**
   * Authentication required with basic security
   */
  authenticated: () => composeMiddleware(
    apiMiddleware({ allowedMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] }),
    securityMiddleware(),
    auditLogging(),
    wrapAuthMiddleware(withAuth()),
    userRateLimit(RATE_LIMIT_CONFIGS.API_DEFAULT)
  ),

  /**
   * Role-based access control with full security
   */
  rbac: (requiredRole: UserRole) => composeMiddleware(
    apiMiddleware({ allowedMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] }),
    securityMiddleware(),
    auditLogging(),
    wrapAuthMiddleware(withAuth([requiredRole])),
    userRateLimit(RATE_LIMIT_CONFIGS.API_DEFAULT)
  ),

  /**
   * High security for sensitive operations (stricter rate limiting)
   */
  sensitive: (requiredRole?: UserRole) => composeMiddleware(
    apiMiddleware({ 
      allowedMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
      requireContentType: 'application/json',
      maxRequestSize: 10 * 1024 * 1024, // 10MB for file uploads
    }),
    securityMiddleware(),
    auditLogging(),
    wrapAuthMiddleware(withAuth(requiredRole ? [requiredRole] : undefined)),
    userRateLimit({
      windowMs: 60 * 1000, // 1 minute
      maxRequests: 30, // 30 requests per minute (stricter)
    })
  ),

  /**
   * Bulk operations security (very strict rate limiting)
   */
  bulkOperations: (requiredRole: UserRole = UserRole.QR_MANAGER) => composeMiddleware(
    apiMiddleware({ 
      allowedMethods: ['POST'],
      requireContentType: 'application/json',
      maxRequestSize: 50 * 1024 * 1024, // 50MB for bulk uploads
    }),
    securityMiddleware(),
    auditLogging(),
    wrapAuthMiddleware(withAuth([requiredRole])),
    userRateLimit(RATE_LIMIT_CONFIGS.API_BULK_OPERATIONS)
  ),

  /**
   * Export operations security
   */
  export: (requiredRole: UserRole = UserRole.ANALYST) => composeMiddleware(
    apiMiddleware({ 
      allowedMethods: ['GET', 'POST'],
      maxRequestSize: 1024 * 1024, // 1MB for export requests
    }),
    securityMiddleware(),
    auditLogging(),
    wrapAuthMiddleware(withAuth([requiredRole])),
    userRateLimit(RATE_LIMIT_CONFIGS.API_EXPORT)
  ),

  /**
   * Authentication endpoints (login, register, etc.)
   */
  auth: () => composeMiddleware(
    apiMiddleware({ 
      allowedMethods: ['POST'],
      requireContentType: 'application/json',
    }),
    securityMiddleware(),
    auditLogging(),
    rateLimit(RATE_LIMIT_CONFIGS.AUTH_LOGIN)
  ),

  /**
   * Registration endpoint (stricter rate limiting)
   */
  register: () => composeMiddleware(
    apiMiddleware({ 
      allowedMethods: ['POST'],
      requireContentType: 'application/json',
    }),
    securityMiddleware(),
    auditLogging(),
    rateLimit(RATE_LIMIT_CONFIGS.AUTH_REGISTER)
  ),

  /**
   * Public endpoints (minimal security)
   */
  public: () => composeMiddleware(
    apiMiddleware({ allowedMethods: ['GET'] }),
    securityMiddleware(),
    rateLimit({
      windowMs: 60 * 1000, // 1 minute
      maxRequests: 200, // 200 requests per minute for public endpoints
    })
  ),

  /**
   * Health check endpoints (no rate limiting)
   */
  health: () => composeMiddleware(
    apiMiddleware({ allowedMethods: ['GET'] }),
    securityMiddleware()
  ),
};

// Endpoint-specific middleware presets
export const EndpointMiddleware = {
  // Dashboard endpoints
  dashboard: SecurityMiddleware.authenticated(),
  dashboardStats: SecurityMiddleware.rbac(UserRole.ANALYST),

  // User management endpoints
  userList: SecurityMiddleware.rbac(UserRole.ADMIN),
  userCreate: SecurityMiddleware.rbac(UserRole.SUPER_ADMIN),
  userUpdate: SecurityMiddleware.rbac(UserRole.ADMIN),
  userDelete: SecurityMiddleware.rbac(UserRole.SUPER_ADMIN),
  userRoles: SecurityMiddleware.rbac(UserRole.ADMIN),

  // QR code management endpoints
  qrList: SecurityMiddleware.rbac(UserRole.QR_MANAGER),
  qrCreate: SecurityMiddleware.sensitive(UserRole.QR_MANAGER),
  qrUpdate: SecurityMiddleware.sensitive(UserRole.QR_MANAGER),
  qrDelete: SecurityMiddleware.sensitive(UserRole.QR_MANAGER),
  qrGenerate: SecurityMiddleware.bulkOperations(UserRole.QR_MANAGER),
  qrBulkImport: SecurityMiddleware.bulkOperations(UserRole.QR_MANAGER),

  // Customer analytics endpoints
  customerList: SecurityMiddleware.rbac(UserRole.ANALYST),
  customerAnalytics: SecurityMiddleware.rbac(UserRole.ANALYST),
  customerExport: SecurityMiddleware.export(UserRole.ANALYST),

  // Export endpoints
  exportCsv: SecurityMiddleware.export(UserRole.ANALYST),
  exportPdf: SecurityMiddleware.export(UserRole.ANALYST),

  // Authentication endpoints
  login: SecurityMiddleware.auth(),
  register: SecurityMiddleware.register(),
  logout: SecurityMiddleware.authenticated(),
  session: SecurityMiddleware.authenticated(),

  // Public endpoints
  health: SecurityMiddleware.health(),
  qrRedirect: SecurityMiddleware.public(),
};

// Utility function to apply middleware to API handler
export function withMiddleware<T extends NextApiRequest & { user?: any; requestId?: string }>(
  middleware: MiddlewareFunction,
  handler: (req: T, res: NextApiResponse) => Promise<void>
) {
  return middleware(handler as any);
}

// Utility function to create secure API handler
export function createSecureHandler(
  middlewareType: keyof typeof EndpointMiddleware,
  handler: (req: NextApiRequest & { user?: any; requestId?: string }, res: NextApiResponse) => Promise<void>
) {
  return withMiddleware(EndpointMiddleware[middlewareType], handler);
}

// Custom middleware builder
export class MiddlewareBuilder {
  private middlewares: MiddlewareFunction[] = [];

  // Add error handling
  withErrorHandling() {
    this.middlewares.push(apiMiddleware());
    return this;
  }

  // Add security headers and input sanitization
  withSecurity() {
    this.middlewares.push(securityMiddleware());
    return this;
  }

  // Add audit logging
  withAuditLogging() {
    this.middlewares.push(auditLogging());
    return this;
  }

  // Add authentication
  withAuth(roles?: UserRole[]) {
    this.middlewares.push(wrapAuthMiddleware(withAuth(roles)));
    return this;
  }

  // Add role-based access control
  withRole(role: UserRole) {
    this.middlewares.push(wrapAuthMiddleware(withAuth([role])));
    return this;
  }

  // Add rate limiting
  withRateLimit(config?: any) {
    this.middlewares.push(rateLimit(config || RATE_LIMIT_CONFIGS.API_DEFAULT));
    return this;
  }

  // Add user-specific rate limiting
  withUserRateLimit(config?: any) {
    this.middlewares.push(userRateLimit(config || RATE_LIMIT_CONFIGS.API_DEFAULT));
    return this;
  }

  // Add method validation
  withMethods(methods: string[]) {
    this.middlewares.push(apiMiddleware({ allowedMethods: methods }));
    return this;
  }

  // Add content type validation
  withContentType(contentType: string = 'application/json') {
    this.middlewares.push(apiMiddleware({ requireContentType: contentType }));
    return this;
  }

  // Add request size validation
  withMaxSize(maxSize: number) {
    this.middlewares.push(apiMiddleware({ maxRequestSize: maxSize }));
    return this;
  }

  // Build the composed middleware
  build(): MiddlewareFunction {
    return composeMiddleware(...this.middlewares);
  }

  // Apply to handler
  apply(handler: (req: NextApiRequest & { user?: any; requestId?: string }, res: NextApiResponse) => Promise<void>) {
    return withMiddleware(this.build(), handler);
  }
}

// Export builder for custom middleware composition
export const middleware = () => new MiddlewareBuilder();