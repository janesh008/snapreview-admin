import { createMocks } from 'node-mocks-http';
import { NextApiRequest, NextApiResponse } from 'next';
import usersHandler from '@/pages/api/users/index';
import userHandler from '@/pages/api/users/[id]';
import rolesHandler from '@/pages/api/users/roles';
import searchHandler from '@/pages/api/users/search';
import { db } from '@/lib/db';
import { AuthService, UserRole } from '@/lib/auth';
import { AuthenticatedApiRequest } from '@/types/api';

// Mock dependencies
jest.mock('@/lib/db');
jest.mock('@/lib/auth');
jest.mock('@/lib/activity-logger');

const mockDb = db as jest.Mocked<typeof db>;
const mockAuthService = AuthService as jest.Mocked<typeof AuthService>;

describe('/api/users API endpoints', () => {
  const mockUser = {
    id: 'user-1',
    email: 'admin@test.com',
    name: 'Admin User',
    role: UserRole.ADMIN,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  };

  const mockToken = 'valid-jwt-token';

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock auth verification
    mockAuthService.verifyToken.mockReturnValue({
      userId: mockUser.id,
      email: mockUser.email,
      role: mockUser.role,
    });
    
    mockAuthService.getUserById.mockResolvedValue(mockUser);
  });

  describe('GET /api/users', () => {
    it('should return paginated list of users', async () => {
      const mockUsers = [
        {
          id: 'user-1',
          email: 'user1@test.com',
          name: 'User 1',
          role: UserRole.ANALYST,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
        {
          id: 'user-2',
          email: 'user2@test.com',
          name: 'User 2',
          role: UserRole.QR_MANAGER,
          created_at: '2024-01-02T00:00:00Z',
          updated_at: '2024-01-02T00:00:00Z',
        },
      ];

      mockDb.queryOne.mockResolvedValue({ total: '2' });
      mockDb.query.mockResolvedValue(mockUsers);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        query: {
          page: '1',
          limit: '20',
        },
      });

      // Add user to request
      (req as AuthenticatedApiRequest).user = mockUser;

      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toHaveLength(2);
      expect(data.pagination).toEqual({
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
        hasNext: false,
        hasPrev: false,
      });
    });

    it('should filter users by role', async () => {
      mockDb.queryOne.mockResolvedValue({ total: '1' });
      mockDb.query.mockResolvedValue([
        {
          id: 'user-1',
          email: 'analyst@test.com',
          name: 'Analyst User',
          role: UserRole.ANALYST,
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      ]);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        query: {
          role: UserRole.ANALYST,
        },
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data[0].role).toBe(UserRole.ANALYST);
    });

    it('should require authentication', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
      });

      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('No token provided');
    });
  });

  describe('POST /api/users', () => {
    it('should create a new user', async () => {
      const newUserData = {
        email: 'newuser@test.com',
        name: 'New User',
        password: 'password123',
        role: UserRole.ANALYST,
      };

      const createdUser = {
        id: 'new-user-id',
        email: newUserData.email,
        name: newUserData.name,
        role: newUserData.role,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      // Mock email uniqueness check
      mockDb.queryOne.mockResolvedValueOnce(null);
      
      // Mock transaction
      mockDb.transaction.mockResolvedValue(createdUser);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        body: newUserData,
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(201);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.email).toBe(newUserData.email);
      expect(data.data.name).toBe(newUserData.name);
      expect(data.data.role).toBe(newUserData.role);
    });

    it('should reject duplicate email', async () => {
      const newUserData = {
        email: 'existing@test.com',
        name: 'New User',
        password: 'password123',
        role: UserRole.ANALYST,
      };

      // Mock existing user
      mockDb.queryOne.mockResolvedValue({ id: 'existing-user-id' });

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        body: newUserData,
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(409);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('User with this email already exists');
    });

    it('should validate required fields', async () => {
      const invalidUserData = {
        email: 'invalid-email',
        name: '',
        password: '123', // Too short
      };

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        body: invalidUserData,
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Validation failed');
    });
  });

  describe('GET /api/users/[id]', () => {
    it('should return user by ID', async () => {
      const targetUser = {
        id: 'target-user-id',
        email: 'target@test.com',
        name: 'Target User',
        role: UserRole.ANALYST,
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
      };

      mockDb.queryOne.mockResolvedValue(targetUser);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        query: {
          id: 'target-user-id',
        },
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await userHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.id).toBe(targetUser.id);
    });

    it('should return 404 for non-existent user', async () => {
      mockDb.queryOne.mockResolvedValue(null);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        query: {
          id: 'non-existent-id',
        },
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await userHandler(req, res);

      expect(res._getStatusCode()).toBe(404);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('User not found');
    });
  });

  describe('PUT /api/users/[id]', () => {
    it('should update user successfully', async () => {
      const existingUser = {
        id: 'target-user-id',
        email: 'target@test.com',
        name: 'Target User',
        role: UserRole.ANALYST,
      };

      const updateData = {
        name: 'Updated Name',
        email: 'updated@test.com',
      };

      const updatedUser = {
        ...existingUser,
        ...updateData,
        updated_at: '2024-01-02T00:00:00Z',
      };

      // Mock existing user lookup
      mockDb.queryOne
        .mockResolvedValueOnce(existingUser) // Initial user lookup
        .mockResolvedValueOnce(null); // Email uniqueness check

      // Mock transaction
      mockDb.transaction.mockResolvedValue(updatedUser);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'PUT',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        query: {
          id: 'target-user-id',
        },
        body: updateData,
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await userHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.name).toBe(updateData.name);
      expect(data.data.email).toBe(updateData.email);
    });

    it('should prevent self-deletion', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'DELETE',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        query: {
          id: mockUser.id, // Same as authenticated user
        },
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await userHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('Cannot delete your own account');
    });
  });

  describe('GET /api/users/roles', () => {
    it('should return available roles and permissions', async () => {
      const roleStats = [
        { role: UserRole.SUPER_ADMIN, user_count: '1' },
        { role: UserRole.ADMIN, user_count: '2' },
        { role: UserRole.ANALYST, user_count: '5' },
        { role: UserRole.QR_MANAGER, user_count: '3' },
      ];

      mockDb.query.mockResolvedValue(roleStats);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await rolesHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.roles).toHaveLength(4);
      expect(data.data.current_user_role).toBe(mockUser.role);
    });
  });

  describe('GET /api/users/search', () => {
    it('should search users by query', async () => {
      const searchResults = [
        {
          id: 'user-1',
          email: 'john@test.com',
          name: 'John Doe',
          role: UserRole.ANALYST,
          recent_activity_count: '5',
          last_activity_at: '2024-01-01T12:00:00Z',
          created_at: '2024-01-01T00:00:00Z',
          updated_at: '2024-01-01T00:00:00Z',
        },
      ];

      mockDb.queryOne.mockResolvedValue({ total: '1' });
      mockDb.query.mockResolvedValue(searchResults);

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${mockToken}`,
        },
        query: {
          q: 'john',
        },
      });

      (req as AuthenticatedApiRequest).user = mockUser;

      await searchHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data).toHaveLength(1);
      expect(data.data[0].name).toBe('John Doe');
      expect(data.search_info.query).toBe('john');
    });
  });
});