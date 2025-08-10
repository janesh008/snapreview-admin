import { createMocks } from 'node-mocks-http';
import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth, UserRole } from '../lib/auth';
import { requirePermissions, requireRoles, Permission } from '../lib/rbac';
import { rateLimit, RATE_LIMIT_CONFIGS } from '../lib/rate-limit';

// Mock the auth service
jest.mock('../lib/auth');
jest.mock('../lib/user-management');

const { AuthService } = require('../lib/auth');

describe('Middleware Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('withAuth middleware', () => {
    const mockHandler = jest.fn().mockImplementation(async (req, res) => {
      res.status(200).json({ success: true, user: req.user });
    });

    beforeEach(() => {
      mockHandler.mockClear();
    });

    it('should authenticate valid token', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ADMIN,
      };

      const mockPayload = {
        userId: 'user-123',
        email: 'test@example.com',
        role: UserRole.ADMIN,
      };

      AuthService.verifyToken.mockReturnValue(mockPayload);
      AuthService.getUserById.mockResolvedValue(mockUser);

      const authenticatedHandler = withAuth()(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: 'Bearer valid-token',
        },
      });

      await authenticatedHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockHandler).toHaveBeenCalledWith(
        expect.objectContaining({ user: mockUser }),
        res
      );
    });

    it('should reject request without token', async () => {
      const authenticatedHandler = withAuth()(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await authenticatedHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('No token provided');
      expect(mockHandler).not.toHaveBeenCalled();
    });

    it('should reject invalid token', async () => {
      AuthService.verifyToken.mockReturnValue(null);

      const authenticatedHandler = withAuth()(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      await authenticatedHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Invalid token');
      expect(mockHandler).not.toHaveBeenCalled();
    });

    it('should reject when user not found', async () => {
      const mockPayload = {
        userId: 'user-123',
        email: 'test@example.com',
        role: UserRole.ADMIN,
      };

      AuthService.verifyToken.mockReturnValue(mockPayload);
      AuthService.getUserById.mockResolvedValue(null);

      const authenticatedHandler = withAuth()(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: 'Bearer valid-token',
        },
      });

      await authenticatedHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('User not found');
      expect(mockHandler).not.toHaveBeenCalled();
    });

    it('should check role permissions when roles specified', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ANALYST,
      };

      const mockPayload = {
        userId: 'user-123',
        email: 'test@example.com',
        role: UserRole.ANALYST,
      };

      AuthService.verifyToken.mockReturnValue(mockPayload);
      AuthService.getUserById.mockResolvedValue(mockUser);

      // Create handler that requires ADMIN role
      const authenticatedHandler = withAuth([UserRole.ADMIN])(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: 'Bearer valid-token',
        },
      });

      await authenticatedHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Insufficient permissions');
      expect(mockHandler).not.toHaveBeenCalled();
    });
  });

  describe('requirePermissions middleware', () => {
    const mockHandler = jest.fn().mockImplementation(async (req, res) => {
      res.status(200).json({ success: true });
    });

    beforeEach(() => {
      mockHandler.mockClear();
    });

    it('should allow access with required permission', async () => {
      const mockUser = {
        id: 'user-123',
        role: UserRole.ADMIN,
      };

      const permissionHandler = requirePermissions(Permission.CREATE_USER)(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
      });

      (req as any).user = mockUser;

      await permissionHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockHandler).toHaveBeenCalled();
    });

    it('should deny access without required permission', async () => {
      const mockUser = {
        id: 'user-123',
        role: UserRole.ANALYST,
      };

      const permissionHandler = requirePermissions(Permission.CREATE_USER)(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
      });

      (req as any).user = mockUser;

      await permissionHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Insufficient permissions');
      expect(mockHandler).not.toHaveBeenCalled();
    });

    it('should require authentication', async () => {
      const permissionHandler = requirePermissions(Permission.CREATE_USER)(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
      });

      await permissionHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Authentication required');
      expect(mockHandler).not.toHaveBeenCalled();
    });
  });

  describe('requireRoles middleware', () => {
    const mockHandler = jest.fn().mockImplementation(async (req, res) => {
      res.status(200).json({ success: true });
    });

    beforeEach(() => {
      mockHandler.mockClear();
    });

    it('should allow access with required role', async () => {
      const mockUser = {
        id: 'user-123',
        role: UserRole.ADMIN,
      };

      const roleHandler = requireRoles(UserRole.ADMIN)(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      (req as any).user = mockUser;

      await roleHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockHandler).toHaveBeenCalled();
    });

    it('should allow access with any of multiple required roles', async () => {
      const mockUser = {
        id: 'user-123',
        role: UserRole.QR_MANAGER,
      };

      const roleHandler = requireRoles([UserRole.ADMIN, UserRole.QR_MANAGER])(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      (req as any).user = mockUser;

      await roleHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockHandler).toHaveBeenCalled();
    });

    it('should deny access without required role', async () => {
      const mockUser = {
        id: 'user-123',
        role: UserRole.ANALYST,
      };

      const roleHandler = requireRoles(UserRole.ADMIN)(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      (req as any).user = mockUser;

      await roleHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Insufficient permissions');
      expect(mockHandler).not.toHaveBeenCalled();
    });
  });

  describe('rateLimit middleware', () => {
    const mockHandler = jest.fn().mockImplementation(async (req, res) => {
      res.status(200).json({ success: true });
    });

    beforeEach(() => {
      mockHandler.mockClear();
      // Clear rate limit store
      jest.clearAllMocks();
    });

    it('should allow requests within limit', async () => {
      const config = { windowMs: 60000, maxRequests: 5 };
      const rateLimitedHandler = rateLimit(config)(mockHandler);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          'user-agent': 'test-agent',
        },
        socket: {
          remoteAddress: '127.0.0.1',
        } as any,
      });

      await rateLimitedHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockHandler).toHaveBeenCalled();
      expect(res.getHeader('X-RateLimit-Limit')).toBe(5);
      expect(res.getHeader('X-RateLimit-Remaining')).toBe(4);
    });

    it('should block requests exceeding limit', async () => {
      const config = { windowMs: 60000, maxRequests: 1 };
      const rateLimitedHandler = rateLimit(config)(mockHandler);

      const createRequest = () => createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          'user-agent': 'test-agent',
        },
        socket: {
          remoteAddress: '127.0.0.1',
        } as any,
      });

      // First request should succeed
      const { req: req1, res: res1 } = createRequest();
      await rateLimitedHandler(req1, res1);
      expect(res1._getStatusCode()).toBe(200);

      // Second request should be blocked
      const { req: req2, res: res2 } = createRequest();
      await rateLimitedHandler(req2, res2);
      expect(res2._getStatusCode()).toBe(429);
      
      const data = JSON.parse(res2._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Too many requests');
      expect(res2.getHeader('Retry-After')).toBeDefined();
    });
  });
});