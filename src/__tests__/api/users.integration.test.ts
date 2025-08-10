import { createMocks } from 'node-mocks-http';
import { NextApiRequest, NextApiResponse } from 'next';
import usersHandler from '@/pages/api/users/index';
import userHandler from '@/pages/api/users/[id]';
import rolesHandler from '@/pages/api/users/roles';
import activityHandler from '@/pages/api/users/activity';
import searchHandler from '@/pages/api/users/search';
import { db } from '@/lib/db';
import { AuthService, UserRole } from '@/lib/auth';
import { AuthenticatedApiRequest } from '@/types/api';
import bcrypt from 'bcryptjs';

// Integration tests with real database operations
describe('User Management API Integration Tests', () => {
  let testUsers: any[] = [];
  let authToken: string;
  let adminUser: any;

  beforeAll(async () => {
    // Create test admin user
    const hashedPassword = await bcrypt.hash('testpassword123', 12);
    
    adminUser = await db.transaction(async (client) => {
      const userResult = await client.query(
        `INSERT INTO users (email, name, password_hash, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, true, NOW(), NOW())
         RETURNING id, email, name, created_at, updated_at`,
        ['admin@integration.test', 'Integration Admin', hashedPassword]
      );
      
      const user = userResult.rows[0];
      
      await client.query(
        `INSERT INTO user_roles (user_id, role, created_at, updated_at)
         VALUES ($1, $2, NOW(), NOW())`,
        [user.id, UserRole.ADMIN]
      );
      
      return { ...user, role: UserRole.ADMIN };
    });

    // Generate auth token
    authToken = AuthService.generateToken({
      userId: adminUser.id,
      email: adminUser.email,
      role: adminUser.role,
    });
  });

  afterAll(async () => {
    // Clean up test data
    if (testUsers.length > 0) {
      const userIds = testUsers.map(u => u.id);
      await db.query('DELETE FROM user_roles WHERE user_id = ANY($1)', [userIds]);
      await db.query('DELETE FROM users WHERE id = ANY($1)', [userIds]);
    }
    
    if (adminUser) {
      await db.query('DELETE FROM user_roles WHERE user_id = $1', [adminUser.id]);
      await db.query('DELETE FROM users WHERE id = $1', [adminUser.id]);
    }
  });

  describe('Complete User Lifecycle', () => {
    it('should create, read, update, and delete a user', async () => {
      // 1. CREATE USER
      const newUserData = {
        email: 'lifecycle@integration.test',
        name: 'Lifecycle Test User',
        password: 'testpassword123',
        role: UserRole.ANALYST,
      };

      const { req: createReq, res: createRes } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        body: newUserData,
      });

      (createReq as AuthenticatedApiRequest).user = adminUser;
      await usersHandler(createReq, createRes);

      expect(createRes._getStatusCode()).toBe(201);
      const createData = JSON.parse(createRes._getData());
      expect(createData.success).toBe(true);
      
      const createdUser = createData.data;
      testUsers.push(createdUser);

      // 2. READ USER
      const { req: readReq, res: readRes } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          id: createdUser.id,
        },
      });

      (readReq as AuthenticatedApiRequest).user = adminUser;
      await userHandler(readReq, readRes);

      expect(readRes._getStatusCode()).toBe(200);
      const readData = JSON.parse(readRes._getData());
      expect(readData.success).toBe(true);
      expect(readData.data.email).toBe(newUserData.email);

      // 3. UPDATE USER
      const updateData = {
        name: 'Updated Lifecycle User',
        role: UserRole.QR_MANAGER,
      };

      const { req: updateReq, res: updateRes } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'PUT',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          id: createdUser.id,
        },
        body: updateData,
      });

      (updateReq as AuthenticatedApiRequest).user = adminUser;
      await userHandler(updateReq, updateRes);

      expect(updateRes._getStatusCode()).toBe(200);
      const updateResponseData = JSON.parse(updateRes._getData());
      expect(updateResponseData.success).toBe(true);
      expect(updateResponseData.data.name).toBe(updateData.name);
      expect(updateResponseData.data.role).toBe(updateData.role);

      // 4. DELETE USER
      const { req: deleteReq, res: deleteRes } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'DELETE',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          id: createdUser.id,
        },
      });

      (deleteReq as AuthenticatedApiRequest).user = adminUser;
      await userHandler(deleteReq, deleteRes);

      expect(deleteRes._getStatusCode()).toBe(200);
      const deleteData = JSON.parse(deleteRes._getData());
      expect(deleteData.success).toBe(true);

      // 5. VERIFY DELETION
      const { req: verifyReq, res: verifyRes } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          id: createdUser.id,
        },
      });

      (verifyReq as AuthenticatedApiRequest).user = adminUser;
      await userHandler(verifyReq, verifyRes);

      expect(verifyRes._getStatusCode()).toBe(404);
      const verifyData = JSON.parse(verifyRes._getData());
      expect(verifyData.success).toBe(false);
    });
  });

  describe('User Listing and Filtering', () => {
    beforeAll(async () => {
      // Create test users with different roles
      const testUserData = [
        { email: 'analyst1@integration.test', name: 'Analyst One', role: UserRole.ANALYST },
        { email: 'analyst2@integration.test', name: 'Analyst Two', role: UserRole.ANALYST },
        { email: 'qrmanager@integration.test', name: 'QR Manager', role: UserRole.QR_MANAGER },
      ];

      for (const userData of testUserData) {
        const hashedPassword = await bcrypt.hash('testpassword123', 12);
        
        const user = await db.transaction(async (client) => {
          const userResult = await client.query(
            `INSERT INTO users (email, name, password_hash, is_active, created_at, updated_at)
             VALUES ($1, $2, $3, true, NOW(), NOW())
             RETURNING id, email, name, created_at, updated_at`,
            [userData.email, userData.name, hashedPassword]
          );
          
          const newUser = userResult.rows[0];
          
          await client.query(
            `INSERT INTO user_roles (user_id, role, created_at, updated_at)
             VALUES ($1, $2, NOW(), NOW())`,
            [newUser.id, userData.role]
          );
          
          return { ...newUser, role: userData.role };
        });
        
        testUsers.push(user);
      }
    });

    it('should list all users with pagination', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          page: '1',
          limit: '10',
        },
      });

      (req as AuthenticatedApiRequest).user = adminUser;
      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.length).toBeGreaterThan(0);
      expect(data.pagination).toBeDefined();
      expect(data.pagination.page).toBe(1);
      expect(data.pagination.limit).toBe(10);
    });

    it('should filter users by role', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          role: UserRole.ANALYST,
        },
      });

      (req as AuthenticatedApiRequest).user = adminUser;
      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.every((user: any) => user.role === UserRole.ANALYST)).toBe(true);
    });

    it('should search users by name', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          q: 'Analyst',
        },
      });

      (req as AuthenticatedApiRequest).user = adminUser;
      await searchHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.some((user: any) => user.name.includes('Analyst'))).toBe(true);
    });
  });

  describe('Role Management', () => {
    it('should get available roles and statistics', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
      });

      (req as AuthenticatedApiRequest).user = adminUser;
      await rolesHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.roles).toBeDefined();
      expect(data.data.current_user_role).toBe(UserRole.ADMIN);
      expect(data.data.current_user_permissions).toBeDefined();
    });

    it('should assign role to user', async () => {
      const targetUser = testUsers.find(u => u.role === UserRole.ANALYST);
      
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        body: {
          user_id: targetUser.id,
          role: UserRole.QR_MANAGER,
        },
      });

      (req as AuthenticatedApiRequest).user = adminUser;
      await rolesHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(true);
      expect(data.data.new_role).toBe(UserRole.QR_MANAGER);
    });
  });

  describe('Activity Logging', () => {
    it('should log and retrieve user activities', async () => {
      // Perform some actions to generate activity logs
      const { req: createReq, res: createRes } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        body: {
          email: 'activity@integration.test',
          name: 'Activity Test User',
          password: 'testpassword123',
          role: UserRole.ANALYST,
        },
      });

      (createReq as AuthenticatedApiRequest).user = adminUser;
      await usersHandler(createReq, createRes);

      // Wait a bit for activity to be logged
      await new Promise(resolve => setTimeout(resolve, 100));

      // Retrieve activity logs
      const { req: activityReq, res: activityRes } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          user_id: adminUser.id,
          page: '1',
          limit: '10',
        },
      });

      (activityReq as AuthenticatedApiRequest).user = adminUser;
      await activityHandler(activityReq, activityRes);

      expect(activityRes._getStatusCode()).toBe(200);
      const data = JSON.parse(activityRes._getData());
      expect(data.success).toBe(true);
      expect(data.data).toBeDefined();
      expect(data.pagination).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle duplicate email creation', async () => {
      const duplicateUserData = {
        email: testUsers[0].email, // Use existing email
        name: 'Duplicate User',
        password: 'testpassword123',
        role: UserRole.ANALYST,
      };

      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'POST',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        body: duplicateUserData,
      });

      (req as AuthenticatedApiRequest).user = adminUser;
      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(409);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('User with this email already exists');
    });

    it('should handle invalid user ID', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        headers: {
          authorization: `Bearer ${authToken}`,
        },
        query: {
          id: 'invalid-uuid',
        },
      });

      (req as AuthenticatedApiRequest).user = adminUser;
      await userHandler(req, res);

      expect(res._getStatusCode()).toBe(404);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
    });

    it('should handle unauthorized access', async () => {
      const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
        method: 'GET',
        // No authorization header
      });

      await usersHandler(req, res);

      expect(res._getStatusCode()).toBe(401);
      const data = JSON.parse(res._getData());
      expect(data.success).toBe(false);
      expect(data.error).toBe('No token provided');
    });
  });
});