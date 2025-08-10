import { AuthService, UserRole } from '../lib/auth';
import { RBACService, Permission } from '../lib/rbac';
import { UserManagementService } from '../lib/user-management';

// Mock the database
jest.mock('../lib/db');

describe('Authentication and RBAC Integration', () => {
  describe('Core Authentication Functions', () => {
    it('should generate and verify JWT tokens', () => {
      const payload = {
        userId: 'test-user-id',
        email: 'test@example.com',
        role: UserRole.ADMIN,
      };

      const token = AuthService.generateToken(payload);
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');

      const decoded = AuthService.verifyToken(token);
      expect(decoded).toBeDefined();
      expect(decoded?.userId).toBe(payload.userId);
      expect(decoded?.email).toBe(payload.email);
      expect(decoded?.role).toBe(payload.role);
    });

    it('should reject invalid tokens', () => {
      const invalidToken = 'invalid.token.here';
      const decoded = AuthService.verifyToken(invalidToken);
      expect(decoded).toBeNull();
    });
  });

  describe('RBAC Permission System', () => {
    it('should correctly assign permissions to roles', () => {
      // Super Admin should have all permissions
      expect(RBACService.hasPermission(UserRole.SUPER_ADMIN, Permission.DELETE_USER)).toBe(true);
      expect(RBACService.hasPermission(UserRole.SUPER_ADMIN, Permission.CREATE_QR)).toBe(true);
      
      // Admin should have user management permissions
      expect(RBACService.hasPermission(UserRole.ADMIN, Permission.CREATE_USER)).toBe(true);
      expect(RBACService.hasPermission(UserRole.ADMIN, Permission.CREATE_QR)).toBe(true);
      
      // Analyst should only have read permissions
      expect(RBACService.hasPermission(UserRole.ANALYST, Permission.VIEW_DASHBOARD)).toBe(true);
      expect(RBACService.hasPermission(UserRole.ANALYST, Permission.CREATE_USER)).toBe(false);
      
      // QR Manager should have QR permissions but not user management
      expect(RBACService.hasPermission(UserRole.QR_MANAGER, Permission.CREATE_QR)).toBe(true);
      expect(RBACService.hasPermission(UserRole.QR_MANAGER, Permission.CREATE_USER)).toBe(false);
    });

    it('should validate role hierarchy correctly', () => {
      // Super admin can manage all roles
      expect(RBACService.canManageRole(UserRole.SUPER_ADMIN, UserRole.ADMIN)).toBe(true);
      expect(RBACService.canManageRole(UserRole.SUPER_ADMIN, UserRole.ANALYST)).toBe(true);
      
      // Admin can manage lower roles
      expect(RBACService.canManageRole(UserRole.ADMIN, UserRole.ANALYST)).toBe(true);
      expect(RBACService.canManageRole(UserRole.ADMIN, UserRole.QR_MANAGER)).toBe(true);
      
      // Admin cannot manage super admin
      expect(RBACService.canManageRole(UserRole.ADMIN, UserRole.SUPER_ADMIN)).toBe(false);
      
      // Lower roles cannot manage others
      expect(RBACService.canManageRole(UserRole.ANALYST, UserRole.QR_MANAGER)).toBe(false);
    });
  });

  describe('User Management Integration', () => {
    it('should validate role assignments correctly', () => {
      // Super admin can assign any role
      expect(UserManagementService.validateRoleAssignment(
        UserRole.SUPER_ADMIN,
        UserRole.ADMIN
      )).toBe(true);
      
      // Admin can assign lower roles
      expect(UserManagementService.validateRoleAssignment(
        UserRole.ADMIN,
        UserRole.ANALYST
      )).toBe(true);
      
      // Admin cannot assign super admin role
      expect(UserManagementService.validateRoleAssignment(
        UserRole.ADMIN,
        UserRole.SUPER_ADMIN
      )).toBe(false);
      
      // Analyst cannot assign any role
      expect(UserManagementService.validateRoleAssignment(
        UserRole.ANALYST,
        UserRole.ANALYST
      )).toBe(false);
    });
  });

  describe('Security Features', () => {
    it('should have proper permission boundaries', () => {
      // Ensure analysts cannot perform destructive operations
      const analystPermissions = RBACService.getRolePermissions(UserRole.ANALYST);
      expect(analystPermissions).not.toContain(Permission.DELETE_USER);
      expect(analystPermissions).not.toContain(Permission.CREATE_USER);
      expect(analystPermissions).not.toContain(Permission.DELETE_QR);
      
      // Ensure QR managers cannot manage users
      const qrManagerPermissions = RBACService.getRolePermissions(UserRole.QR_MANAGER);
      expect(qrManagerPermissions).not.toContain(Permission.CREATE_USER);
      expect(qrManagerPermissions).not.toContain(Permission.DELETE_USER);
      expect(qrManagerPermissions).not.toContain(Permission.MANAGE_ROLES);
    });

    it('should enforce role hierarchy in operations', () => {
      // Test role hierarchy validation
      expect(RBACService.validateRoleHierarchy(UserRole.SUPER_ADMIN, UserRole.ADMIN)).toBe(true);
      expect(RBACService.validateRoleHierarchy(UserRole.ADMIN, UserRole.ANALYST)).toBe(true);
      expect(RBACService.validateRoleHierarchy(UserRole.ANALYST, UserRole.ADMIN)).toBe(false);
      expect(RBACService.validateRoleHierarchy(UserRole.QR_MANAGER, UserRole.ADMIN)).toBe(false);
    });
  });
});