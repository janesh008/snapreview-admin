# Security Middleware Guide

This guide explains how to use the comprehensive security middleware system implemented for the QR Admin Panel.

## Overview

The security middleware system provides:

1. **Rate Limiting** - Prevents abuse by limiting requests per time window
2. **Input Sanitization** - Removes dangerous content from user inputs
3. **XSS Protection** - Sets security headers and prevents cross-site scripting
4. **Audit Logging** - Tracks all user actions for security monitoring
5. **API Error Handling** - Standardized error responses with proper logging
6. **Authentication & Authorization** - Role-based access control

## Quick Start

### Using Predefined Middleware

```typescript
import { createSecureHandler } from '../lib/middleware';

async function myHandler(req, res) {
  // Your business logic here
}

// Apply predefined security for user management
export default createSecureHandler('userList', myHandler);
```

### Using Custom Middleware Builder

```typescript
import { middleware } from '../lib/middleware';

const secureHandler = middleware()
  .withErrorHandling()
  .withSecurity()
  .withAuth([UserRole.ADMIN])
  .withRateLimit()
  .apply(myHandler);

export default secureHandler;
```

## Available Middleware Components

### 1. Rate Limiting

Prevents abuse by limiting requests per time window.

```typescript
import { rateLimit, RATE_LIMIT_CONFIGS } from '../lib/rate-limit';

// Basic rate limiting (100 requests/minute)
const rateLimited = rateLimit(RATE_LIMIT_CONFIGS.API_DEFAULT)(handler);

// Custom rate limiting
const customRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 50, // 50 requests per minute
})(handler);
```

**Rate Limit Configurations:**
- `AUTH_LOGIN`: 5 attempts per 15 minutes
- `AUTH_REGISTER`: 3 registrations per hour
- `API_DEFAULT`: 100 requests per minute
- `API_BULK_OPERATIONS`: 10 operations per minute
- `API_EXPORT`: 20 exports per hour

### 2. Input Sanitization

Removes dangerous content from user inputs.

```typescript
import { SecurityUtils, inputSanitization } from '../lib/security';

// Automatic sanitization middleware
const sanitized = inputSanitization()(handler);

// Manual sanitization
const cleanText = SecurityUtils.sanitizeText(userInput);
const cleanHtml = SecurityUtils.sanitizeHtml(htmlContent);
const cleanSql = SecurityUtils.sanitizeSqlInput(sqlInput);
const cleanEmail = SecurityUtils.sanitizeEmail(email);
const cleanUrl = SecurityUtils.sanitizeUrl(url);
const cleanFileName = SecurityUtils.sanitizeFileName(fileName);
```

### 3. XSS Protection

Sets security headers to prevent cross-site scripting attacks.

```typescript
import { xssProtection } from '../lib/security';

const protected = xssProtection()(handler);
```

**Security Headers Set:**
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `X-XSS-Protection: 1; mode=block`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Content-Security-Policy: ...`

### 4. Audit Logging

Tracks user actions for security monitoring.

```typescript
import { AuditLogger, AuditAction, auditLogging } from '../lib/audit-logger';

// Automatic logging middleware
const logged = auditLogging()(handler);

// Manual logging
await AuditLogger.logAuth(AuditAction.LOGIN_SUCCESS, req, userId);
await AuditLogger.logUserManagement(AuditAction.USER_CREATE, req, actorId, targetId);
await AuditLogger.logQrCode(AuditAction.QR_CREATE, req, userId, qrCodeId);
await AuditLogger.logSecurity(AuditAction.UNAUTHORIZED_ACCESS, req, userId);
```

### 5. API Error Handling

Provides standardized error responses with proper logging.

```typescript
import { ApiErrorHandler, ApiException } from '../lib/api-error-handler';

// In your handler
try {
  // Business logic
  ApiErrorHandler.sendSuccess(res, data, 'Success message', req.requestId);
} catch (error) {
  // Automatic error handling by middleware
  throw new ApiException('Custom error', 400, { details: 'info' });
}
```

### 6. Authentication & Authorization

Role-based access control with JWT tokens.

```typescript
import { withAuth, UserRole } from '../lib/auth';

// Require authentication
const authenticated = withAuth()(handler);

// Require specific role
const adminOnly = withAuth([UserRole.ADMIN])(handler);

// Multiple roles allowed
const adminOrManager = withAuth([UserRole.ADMIN, UserRole.QR_MANAGER])(handler);
```

**Available Roles:**
- `SUPER_ADMIN`: Full system access
- `ADMIN`: User and system management
- `ANALYST`: Analytics and reporting
- `QR_MANAGER`: QR code management

## Predefined Security Presets

### Basic Security
```typescript
SecurityMiddleware.basic()
```
- API error handling
- Input sanitization & XSS protection
- Basic rate limiting (100 req/min)

### Authenticated Endpoints
```typescript
SecurityMiddleware.authenticated()
```
- All basic security features
- Authentication required
- Audit logging
- User-specific rate limiting

### Role-Based Access Control
```typescript
SecurityMiddleware.rbac(UserRole.ADMIN)
```
- All authenticated features
- Specific role required

### High Security (Sensitive Operations)
```typescript
SecurityMiddleware.sensitive(UserRole.QR_MANAGER)
```
- All RBAC features
- Stricter rate limiting (30 req/min)
- Content-type validation
- Larger request size limit (10MB)

### Bulk Operations
```typescript
SecurityMiddleware.bulkOperations(UserRole.QR_MANAGER)
```
- High security features
- Very strict rate limiting (10 req/min)
- POST method only
- Large request size limit (50MB)

### Export Operations
```typescript
SecurityMiddleware.export(UserRole.ANALYST)
```
- RBAC with analyst role
- Export-specific rate limiting (20/hour)
- GET/POST methods allowed

### Authentication Endpoints
```typescript
SecurityMiddleware.auth()
```
- Basic security
- POST method only
- Authentication-specific rate limiting

### Public Endpoints
```typescript
SecurityMiddleware.public()
```
- Basic security
- GET method only
- Higher rate limit (200 req/min)

## Endpoint-Specific Presets

Use these for common endpoint patterns:

```typescript
import { EndpointMiddleware } from '../lib/middleware';

// Dashboard
export default createSecureHandler('dashboard', handler);
export default createSecureHandler('dashboardStats', handler);

// User Management
export default createSecureHandler('userList', handler);
export default createSecureHandler('userCreate', handler);
export default createSecureHandler('userUpdate', handler);
export default createSecureHandler('userDelete', handler);

// QR Code Management
export default createSecureHandler('qrList', handler);
export default createSecureHandler('qrCreate', handler);
export default createSecureHandler('qrGenerate', handler);
export default createSecureHandler('qrBulkImport', handler);

// Customer Analytics
export default createSecureHandler('customerList', handler);
export default createSecureHandler('customerAnalytics', handler);
export default createSecureHandler('customerExport', handler);

// Authentication
export default createSecureHandler('login', handler);
export default createSecureHandler('register', handler);
export default createSecureHandler('logout', handler);

// Public
export default createSecureHandler('health', handler);
```

## Custom Middleware Builder

For maximum flexibility, use the middleware builder:

```typescript
import { middleware, UserRole } from '../lib/middleware';

const customMiddleware = middleware()
  .withErrorHandling()           // Add error handling
  .withSecurity()               // Add input sanitization & XSS protection
  .withAuditLogging()           // Add audit logging
  .withAuth([UserRole.ADMIN])   // Require admin role
  .withRateLimit({              // Custom rate limiting
    windowMs: 60 * 1000,
    maxRequests: 50,
  })
  .withMethods(['GET', 'POST'])  // Allow specific methods
  .withContentType('application/json') // Require JSON content
  .withMaxSize(5 * 1024 * 1024) // 5MB max request size
  .build();

export default customMiddleware(handler);

// Or use .apply() for convenience
export default middleware()
  .withErrorHandling()
  .withSecurity()
  .withAuth()
  .apply(handler);
```

## Error Handling

The middleware provides standardized error responses:

```json
{
  "success": false,
  "error": "ValidationError",
  "message": "Request validation failed",
  "code": 422,
  "details": {
    "validation_errors": [...]
  },
  "timestamp": "2023-01-01T00:00:00.000Z",
  "request_id": "req_1234567890_abc123"
}
```

**Common Error Codes:**
- `400`: Bad Request
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `422`: Validation Error
- `429`: Rate Limit Exceeded
- `500`: Internal Server Error

## Security Best Practices

1. **Always use middleware** - Never create unprotected endpoints
2. **Use appropriate presets** - Choose the right security level for your endpoint
3. **Validate inputs** - The middleware sanitizes, but you should still validate
4. **Log sensitive operations** - Use audit logging for important actions
5. **Monitor rate limits** - Watch for abuse patterns in logs
6. **Use HTTPS** - Always use HTTPS in production
7. **Keep dependencies updated** - Regularly update security-related packages

## Monitoring and Alerts

Monitor these metrics for security:

1. **Rate limit violations** - High frequency may indicate abuse
2. **Authentication failures** - Multiple failures may indicate attacks
3. **Unauthorized access attempts** - Monitor 401/403 responses
4. **Input sanitization triggers** - Track when dangerous content is detected
5. **Error rates** - High error rates may indicate attacks or issues

## Testing Security Middleware

```typescript
import { createMocks } from 'node-mocks-http';
import { SecurityMiddleware } from '../lib/middleware';

describe('Security Tests', () => {
  it('should block unauthorized access', async () => {
    const handler = jest.fn();
    const middleware = SecurityMiddleware.rbac(UserRole.ADMIN)(handler);
    
    const { req, res } = createMocks({
      method: 'GET',
      // No authorization header
    });
    
    await middleware(req, res);
    
    expect(res._getStatusCode()).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });
  
  it('should sanitize malicious input', async () => {
    const handler = jest.fn();
    const middleware = SecurityMiddleware.basic()(handler);
    
    const { req, res } = createMocks({
      method: 'POST',
      body: {
        name: '<script>alert("xss")</script>John',
      },
    });
    
    await middleware(req, res);
    
    expect(req.body.name).toBe('John');
    expect(handler).toHaveBeenCalled();
  });
});
```

## Troubleshooting

### Common Issues

1. **Rate limit exceeded unexpectedly**
   - Check if multiple users share the same IP
   - Consider using user-specific rate limiting
   - Adjust rate limit configuration

2. **Authentication failures**
   - Verify JWT token format and expiration
   - Check if user exists and is active
   - Ensure correct role assignments

3. **Input sanitization too aggressive**
   - Review sanitization rules
   - Use manual sanitization for specific cases
   - Whitelist safe content patterns

4. **Performance issues**
   - Monitor middleware execution time
   - Consider caching for expensive operations
   - Optimize database queries in auth checks

### Debug Mode

Enable debug logging in development:

```typescript
// Set environment variable
process.env.DEBUG_SECURITY = 'true';

// Or add to your handler
console.log('Request details:', {
  method: req.method,
  url: req.url,
  user: req.user,
  requestId: req.requestId,
});
```

This comprehensive security middleware system provides enterprise-grade protection for your API endpoints while maintaining flexibility and ease of use.