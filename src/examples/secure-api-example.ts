import { NextApiRequest, NextApiResponse } from 'next';
import { createSecureHandler, EndpointMiddleware, middleware } from '../lib/middleware';
import { ApiErrorHandler } from '../lib/api-error-handler';
import { UserRole } from '../lib/auth';

// Example 1: Using predefined middleware for user management
async function userManagementHandler(
  req: NextApiRequest & { user?: any; requestId?: string },
  res: NextApiResponse
) {
  try {
    // Your business logic here
    const users: any[] = []; // Fetch users from database
    
    ApiErrorHandler.sendSuccess(res, users, 'Users retrieved successfully', req.requestId);
  } catch (error) {
    // Error handling is automatically done by the middleware
    throw error;
  }
}

// Apply predefined security middleware for user management
export const secureUserManagement = createSecureHandler('userList', userManagementHandler);

// Example 2: Using custom middleware builder
async function customHandler(
  req: NextApiRequest & { user?: any; requestId?: string },
  res: NextApiResponse
) {
  try {
    // Your business logic here
    const data = { message: 'Custom endpoint accessed successfully' };
    
    ApiErrorHandler.sendSuccess(res, data, 'Success', req.requestId);
  } catch (error) {
    throw error;
  }
}

// Build custom middleware
export const customSecureHandler = middleware()
  .withErrorHandling()
  .withSecurity()
  .withAuditLogging()
  .withAuth([UserRole.ADMIN])
  .withRateLimit()
  .withMethods(['GET', 'POST'])
  .withContentType('application/json')
  .withMaxSize(1024 * 1024) // 1MB
  .apply(customHandler);

// Example 3: QR code generation with bulk operations security
async function qrGenerationHandler(
  req: NextApiRequest & { user?: any; requestId?: string },
  res: NextApiResponse
) {
  try {
    const { quantity = 1 } = req.body;
    
    // Validate input
    if (quantity > 1000) {
      throw new Error('Cannot generate more than 1000 QR codes at once');
    }
    
    // Generate QR codes (mock implementation)
    const qrCodes = Array.from({ length: quantity }, (_, i) => ({
      id: `qr_${i + 1}`,
      code: Math.random().toString(36).substr(2, 8),
      url: `https://review.snapreview.ai/${Math.random().toString(36).substr(2, 8)}`,
    }));
    
    ApiErrorHandler.sendSuccess(res, qrCodes, `Generated ${quantity} QR codes`, req.requestId);
  } catch (error) {
    throw error;
  }
}

// Apply bulk operations security
export const secureQrGeneration = createSecureHandler('qrGenerate', qrGenerationHandler);

// Example 4: Public endpoint with minimal security
async function publicHandler(
  req: NextApiRequest & { user?: any; requestId?: string },
  res: NextApiResponse
) {
  try {
    const data = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: '1.0.0',
    };
    
    ApiErrorHandler.sendSuccess(res, data, 'Service is healthy', req.requestId);
  } catch (error) {
    throw error;
  }
}

// Apply public endpoint security
export const publicHealthCheck = createSecureHandler('health', publicHandler);

// Example 5: Export functionality with role-based access
async function exportHandler(
  req: NextApiRequest & { user?: any; requestId?: string },
  res: NextApiResponse
) {
  try {
    const { format = 'csv', filters = {} } = req.query;
    
    // Mock export data
    const exportData = {
      format,
      filters,
      downloadUrl: `https://example.com/exports/export_${Date.now()}.${format}`,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
    };
    
    ApiErrorHandler.sendSuccess(res, exportData, 'Export generated successfully', req.requestId);
  } catch (error) {
    throw error;
  }
}

// Apply export security
export const secureExport = createSecureHandler('exportCsv', exportHandler);

// Example 6: Authentication endpoint
async function loginHandler(
  req: NextApiRequest & { user?: any; requestId?: string },
  res: NextApiResponse
) {
  try {
    const { email, password } = req.body;
    
    // Mock authentication
    if (email === 'admin@example.com' && password === 'password') {
      const token = 'mock_jwt_token';
      const user = {
        id: 'user_123',
        email,
        name: 'Admin User',
        role: UserRole.ADMIN,
      };
      
      ApiErrorHandler.sendSuccess(res, { user, token }, 'Login successful', req.requestId);
    } else {
      throw new Error('Invalid credentials');
    }
  } catch (error) {
    throw error;
  }
}

// Apply authentication endpoint security
export const secureLogin = createSecureHandler('login', loginHandler);

// Example usage in Next.js API route:
/*
// pages/api/users/index.ts
import { secureUserManagement } from '../../../examples/secure-api-example';
export default secureUserManagement;

// pages/api/qr/generate.ts
import { secureQrGeneration } from '../../../examples/secure-api-example';
export default secureQrGeneration;

// pages/api/health.ts
import { publicHealthCheck } from '../../../examples/secure-api-example';
export default publicHealthCheck;

// pages/api/export/csv.ts
import { secureExport } from '../../../examples/secure-api-example';
export default secureExport;

// pages/api/auth/login.ts
import { secureLogin } from '../../../examples/secure-api-example';
export default secureLogin;
*/