import { UserManagementService } from '../lib/user-management';
import { UserRole } from '../lib/auth';
import { db } from '../lib/db';

// Mock the database
jest.mock('../lib/db');
const mockDb = db as jest.Mocked<typeof db>;

// Mock the DatabaseUtils
jest.mock('../lib/database-utils');
import { DatabaseUtils } from '../lib/database-utils';
const mockDatabaseUtils = DatabaseUtils as jest.Mocked<typeof DatabaseUtils>;

describe('UserManagementService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getUserById', () => {
    it('should return user with role when found', async () => {
      const mockUser = {
        id: 'test-user-id',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ADMIN,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
        is_active: true,
      };

      mockDb.queryOne.mockResolvedValue(mockUser);

      const user = await UserManagementService.getUserById('test-user-id');
      
      expect(user).toEqual(mockUser);
      expect(mockDb.queryOne).toHaveBeenCalledWith(
        expect.stringContaining('SELECT u.id, u.email, u.name'),
        ['test-user-id']
      );
    });

    it('should return null when user not found', async () => {
      mockDb.queryOne.mockResolvedValue(null);

      const user = await UserManagementService.getUserById('nonexistent-id');
      
      expect(user).toBeNull();
    });
  });

  describe('updateUser', () => {
    it('should update user successfully', async () => {
      const mockUpdatedUser = {
        id: 'test-user-id',
        email: 'updated@example.com',
        name: 'Updated User',
        role: UserRole.ANALYST,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-02T00:00:00Z',
        is_active: true,
      };

      const mockTransaction = jest.fn().mockImplementation(async (callback) => {
        const mockClient = {
          query: jest.fn()
            .mockResolvedValueOnce({}) // User update
            .mockResolvedValueOnce({}) // Role update
            .mockResolvedValueOnce({ rows: [mockUpdatedUser] }), // Get updated user
        };
        return callback(mockClient);
      });

      mockDb.transaction = mockTransaction;

      const result = await UserManagementService.updateUser(
        'test-user-id',
        {
          name: 'Updated User',
          email: 'updated@example.com',
          role: UserRole.ANALYST,
        },
        'admin-user-id'
      );

      expect(result).toEqual(mockUpdatedUser);
      expect(mockTransaction).toHaveBeenCalled();
    });
  });

  describe('deleteUser', () => {
    it('should soft delete user', async () => {
      mockDb.query.mockResolvedValue([]);

      await UserManagementService.deleteUser('test-user-id', 'admin-user-id');

      expect(mockDb.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE users'),
        ['test-user-id']
      );
    });
  });

  describe('logActivity', () => {
    it('should log user activity', async () => {
      mockDb.query.mockResolvedValue([]);

      await UserManagementService.logActivity({
        userId: 'test-user-id',
        action: 'LOGIN',
        resourceType: 'auth',
        details: { success: true },
        ipAddress: '127.0.0.1',
        userAgent: 'test-agent',
      });

      expect(mockDb.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO activity_logs'),
        [
          'test-user-id',
          'LOGIN',
          'auth',
          undefined,
          '{"success":true}',
          '127.0.0.1',
          'test-agent',
        ]
      );
    });
  });

  describe('getUserStats', () => {
    it('should return user statistics', async () => {
      const mockResults = [
        { count: '100' }, // total
        { count: '95' },  // active
        { count: '5' },   // inactive
        [
          { role: UserRole.SUPER_ADMIN, count: '2' },
          { role: UserRole.ADMIN, count: '10' },
          { role: UserRole.ANALYST, count: '50' },
          { role: UserRole.QR_MANAGER, count: '33' },
        ]
      ];

      mockDb.queryOne
        .mockResolvedValueOnce(mockResults[0])
        .mockResolvedValueOnce(mockResults[1])
        .mockResolvedValueOnce(mockResults[2]);
      
      mockDb.query.mockResolvedValue(mockResults[3]);

      const stats = await UserManagementService.getUserStats();

      expect(stats).toEqual({
        total: 100,
        active: 95,
        inactive: 5,
        byRole: {
          [UserRole.SUPER_ADMIN]: 2,
          [UserRole.ADMIN]: 10,
          [UserRole.ANALYST]: 50,
          [UserRole.QR_MANAGER]: 33,
        },
      });
    });
  });

  describe('validateRoleAssignment', () => {
    it('should allow super admin to assign any role', () => {
      expect(UserManagementService.validateRoleAssignment(
        UserRole.SUPER_ADMIN,
        UserRole.ADMIN
      )).toBe(true);
      
      expect(UserManagementService.validateRoleAssignment(
        UserRole.SUPER_ADMIN,
        UserRole.ANALYST
      )).toBe(true);
    });

    it('should allow admin to assign analyst and qr_manager roles', () => {
      expect(UserManagementService.validateRoleAssignment(
        UserRole.ADMIN,
        UserRole.ANALYST
      )).toBe(true);
      
      expect(UserManagementService.validateRoleAssignment(
        UserRole.ADMIN,
        UserRole.QR_MANAGER
      )).toBe(true);
    });

    it('should not allow admin to assign super admin or admin roles', () => {
      expect(UserManagementService.validateRoleAssignment(
        UserRole.ADMIN,
        UserRole.SUPER_ADMIN
      )).toBe(false);
      
      expect(UserManagementService.validateRoleAssignment(
        UserRole.ADMIN,
        UserRole.ADMIN
      )).toBe(false);
    });

    it('should not allow analyst to assign any role', () => {
      expect(UserManagementService.validateRoleAssignment(
        UserRole.ANALYST,
        UserRole.ANALYST
      )).toBe(false);
    });

    it('should not allow qr_manager to assign any role', () => {
      expect(UserManagementService.validateRoleAssignment(
        UserRole.QR_MANAGER,
        UserRole.ANALYST
      )).toBe(false);
    });
  });
});