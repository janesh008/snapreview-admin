import { createMocks } from 'node-mocks-http';
import { NextApiRequest, NextApiResponse } from 'next';
import loginHandler from '../../pages/api/auth/login';
import logoutHandler from '../../pages/api/auth/logout';
import sessionHandler from '../../pages/api/auth/session';
import registerHandler from '../../pages/api/auth/register';
import { AuthService, UserRole } from '../../lib/auth';

// Mock the database and auth service
jest.mock('../../lib/auth');
jest.mock('../../lib/user-management');
jest.mock('../../lib/rate-limit');

const mockAuthService = AuthService as jest.Mocked<typeof AuthService>;

describe('/api/auth integration tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/auth/login', () => {
    it('should login successfully with valid credentials', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ADMIN,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
      };

      const mockAuthResult = {
        user: mockUser,
        token: 'mock-jwt-token',
      };

      mockAuthService.authenticate.mockResolvedValue(mockAuthResult);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          email: 'test@example.com',
          password: 'password123',
        },
      });

      await loginHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.user).toEqual(mockUser);
      expect(data.data.token).toBe('mock-jwt-token');
    });

    it('should reject invalid credentials', async () => {
      mockAuthService.authenticate.mockResolvedValue(null);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          email: 'test@example.com',
          password: 'wrongpassword',
        },
      });

      await loginHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Invalid email or password');
    });

    it('should validate required fields', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          email: 'test@example.com',
          // missing password
        },
      });

      await loginHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Validation failed');
    });

    it('should reject non-POST requests', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await loginHandler(req, res);

      expect(res._getStatusCode()).toBe(405);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Method not allowed');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout successfully', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: 'Bearer mock-token',
        },
      });

      await logoutHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.message).toBe('Logged out successfully');
    });

    it('should handle logout without token', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
      });

      await logoutHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
    });
  });

  describe('GET /api/auth/session', () => {
    it('should return session info for valid token', async () => {
      const mockUser = {
        id: 'user-123',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ADMIN,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
      };

      const mockPayload = {
        userId: 'user-123',
        email: 'test@example.com',
        role: UserRole.ADMIN,
        exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
      };

      mockAuthService.verifyToken.mockReturnValue(mockPayload);
      mockAuthService.getUserById.mockResolvedValue(mockUser);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: 'Bearer valid-token',
        },
      });

      await sessionHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.user).toEqual(mockUser);
      expect(data.data.token_expires_at).toBeDefined();
    });

    it('should reject invalid token', async () => {
      mockAuthService.verifyToken.mockReturnValue(null);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      await sessionHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Invalid or expired token');
    });

    it('should reject request without token', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await sessionHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('No token provided');
    });
  });

  describe('POST /api/auth/register', () => {
    it('should register user successfully with proper permissions', async () => {
      const mockNewUser = {
        id: 'new-user-123',
        email: 'newuser@example.com',
        name: 'New User',
        role: UserRole.ANALYST,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
      };

      // Mock the UserManagementService
      const { UserManagementService } = require('../../lib/user-management');
      UserManagementService.validateRoleAssignment.mockReturnValue(true);
      UserManagementService.createUser.mockResolvedValue(mockNewUser);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          email: 'newuser@example.com',
          name: 'New User',
          password: 'password123',
          role: 'analyst',
        },
      });

      // Mock authenticated user
      (req as any).user = {
        id: 'admin-123',
        role: UserRole.ADMIN,
      };

      await registerHandler(req, res);

      expect(res._getStatusCode()).toBe(201);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.email).toBe('newuser@example.com');
      expect(data.message).toBe('User created successfully');
    });

    it('should validate input fields', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          email: 'invalid-email',
          name: 'A', // too short
          password: '123', // too short
        },
      });

      // Mock authenticated user
      (req as any).user = {
        id: 'admin-123',
        role: UserRole.ADMIN,
      };

      await registerHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Validation failed');
      expect(data.details).toBeDefined();
    });

    it('should reject unauthorized role assignment', async () => {
      const { UserManagementService } = require('../../lib/user-management');
      UserManagementService.validateRoleAssignment.mockReturnValue(false);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        body: {
          email: 'newuser@example.com',
          name: 'New User',
          password: 'password123',
          role: 'super_admin',
        },
      });

      // Mock authenticated user with insufficient permissions
      (req as any).user = {
        id: 'analyst-123',
        role: UserRole.ANALYST,
      };

      await registerHandler(req, res);

      expect(res._getStatusCode()).toBe(403);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Insufficient permissions to assign this role');
    });
  });
});