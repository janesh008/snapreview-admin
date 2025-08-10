import { RBACService, Permission, ROLE_PERMISSIONS } from '../lib/rbac';
import { UserRole } from '../lib/auth';

describe('RBACService', () => {
  describe('hasPermission', () => {
    it('should return true for super admin with any permission', () => {
      const result = RBACService.hasPermission(UserRole.SUPER_ADMIN, Permission.DELETE_USER);
      expect(result).toBe(true);
    });

    it('should return true for admin with user creation permission', () => {
      const result = RBACService.hasPermission(UserRole.ADMIN, Permission.CREATE_USER);
      expect(result).toBe(true);
    });

    it('should return false for analyst with user creation permission', () => {
      const result = RBACService.hasPermission(UserRole.ANALYST, Permission.CREATE_USER);
      expect(result).toBe(false);
    });

    it('should return true for qr_manager with QR creation permission', () => {
      const result = RBACService.hasPermission(UserRole.QR_MANAGER, Permission.CREATE_QR);
      expect(result).toBe(true);
    });

    it('should return false for analyst with QR creation permission', () => {
      const result = RBACService.hasPermission(UserRole.ANALYST, Permission.CREATE_QR);
      expect(result).toBe(false);
    });
  });

  describe('hasAnyPermission', () => {
    it('should return true if user has at least one permission', () => {
      const permissions = [Permission.CREATE_USER, Permission.VIEW_DASHBOARD];
      const result = RBACService.hasAnyPermission(UserRole.ADMIN, permissions);
      expect(result).toBe(true);
    });

    it('should return false if user has none of the permissions', () => {
      const permissions = [Permission.CREATE_USER, Permission.DELETE_USER];
      const result = RBACService.hasAnyPermission(UserRole.ANALYST, permissions);
      expect(result).toBe(false);
    });
  });

  describe('hasAllPermissions', () => {
    it('should return true if user has all permissions', () => {
      const permissions = [Permission.VIEW_DASHBOARD, Permission.VIEW_CUSTOMERS];
      const result = RBACService.hasAllPermissions(UserRole.ANALYST, permissions);
      expect(result).toBe(true);
    });

    it('should return false if user is missing any permission', () => {
      const permissions = [Permission.VIEW_DASHBOARD, Permission.CREATE_USER];
      const result = RBACService.hasAllPermissions(UserRole.ANALYST, permissions);
      expect(result).toBe(false);
    });
  });

  describe('getRolePermissions', () => {
    it('should return all permissions for super admin', () => {
      const permissions = RBACService.getRolePermissions(UserRole.SUPER_ADMIN);
      expect(permissions).toEqual(ROLE_PERMISSIONS[UserRole.SUPER_ADMIN]);
      expect(permissions.length).toBeGreaterThan(10);
    });

    it('should return limited permissions for analyst', () => {
      const permissions = RBACService.getRolePermissions(UserRole.ANALYST);
      expect(permissions).toEqual(ROLE_PERMISSIONS[UserRole.ANALYST]);
      expect(permissions).not.toContain(Permission.CREATE_USER);
      expect(permissions).toContain(Permission.VIEW_DASHBOARD);
    });
  });

  describe('canManageRole', () => {
    it('should allow super admin to manage any role', () => {
      expect(RBACService.canManageRole(UserRole.SUPER_ADMIN, UserRole.ADMIN)).toBe(true);
      expect(RBACService.canManageRole(UserRole.SUPER_ADMIN, UserRole.ANALYST)).toBe(true);
      expect(RBACService.canManageRole(UserRole.SUPER_ADMIN, UserRole.QR_MANAGER)).toBe(true);
    });

    it('should allow admin to manage analyst and qr_manager', () => {
      expect(RBACService.canManageRole(UserRole.ADMIN, UserRole.ANALYST)).toBe(true);
      expect(RBACService.canManageRole(UserRole.ADMIN, UserRole.QR_MANAGER)).toBe(true);
    });

    it('should not allow admin to manage super admin or other admins', () => {
      expect(RBACService.canManageRole(UserRole.ADMIN, UserRole.SUPER_ADMIN)).toBe(false);
      expect(RBACService.canManageRole(UserRole.ADMIN, UserRole.ADMIN)).toBe(false);
    });

    it('should not allow analyst to manage any role', () => {
      expect(RBACService.canManageRole(UserRole.ANALYST, UserRole.ANALYST)).toBe(false);
      expect(RBACService.canManageRole(UserRole.ANALYST, UserRole.QR_MANAGER)).toBe(false);
    });

    it('should not allow qr_manager to manage any role', () => {
      expect(RBACService.canManageRole(UserRole.QR_MANAGER, UserRole.ANALYST)).toBe(false);
      expect(RBACService.canManageRole(UserRole.QR_MANAGER, UserRole.QR_MANAGER)).toBe(false);
    });
  });

  describe('validateRoleHierarchy', () => {
    it('should validate role hierarchy correctly', () => {
      // Super admin can perform operations on all roles
      expect(RBACService.validateRoleHierarchy(UserRole.SUPER_ADMIN, UserRole.ADMIN)).toBe(true);
      expect(RBACService.validateRoleHierarchy(UserRole.SUPER_ADMIN, UserRole.ANALYST)).toBe(true);
      
      // Admin can perform operations on analyst and qr_manager
      expect(RBACService.validateRoleHierarchy(UserRole.ADMIN, UserRole.ANALYST)).toBe(true);
      expect(RBACService.validateRoleHierarchy(UserRole.ADMIN, UserRole.QR_MANAGER)).toBe(true);
      
      // Admin cannot perform operations on super admin
      expect(RBACService.validateRoleHierarchy(UserRole.ADMIN, UserRole.SUPER_ADMIN)).toBe(false);
      
      // Analyst cannot perform operations on higher roles
      expect(RBACService.validateRoleHierarchy(UserRole.ANALYST, UserRole.ADMIN)).toBe(false);
      expect(RBACService.validateRoleHierarchy(UserRole.ANALYST, UserRole.SUPER_ADMIN)).toBe(false);
    });
  });
});

describe('ROLE_PERMISSIONS', () => {
  it('should have permissions defined for all roles', () => {
    expect(ROLE_PERMISSIONS[UserRole.SUPER_ADMIN]).toBeDefined();
    expect(ROLE_PERMISSIONS[UserRole.ADMIN]).toBeDefined();
    expect(ROLE_PERMISSIONS[UserRole.ANALYST]).toBeDefined();
    expect(ROLE_PERMISSIONS[UserRole.QR_MANAGER]).toBeDefined();
  });

  it('should have super admin with most permissions', () => {
    const superAdminPerms = ROLE_PERMISSIONS[UserRole.SUPER_ADMIN];
    const adminPerms = ROLE_PERMISSIONS[UserRole.ADMIN];
    const analystPerms = ROLE_PERMISSIONS[UserRole.ANALYST];
    const qrManagerPerms = ROLE_PERMISSIONS[UserRole.QR_MANAGER];

    expect(superAdminPerms.length).toBeGreaterThanOrEqual(adminPerms.length);
    expect(superAdminPerms.length).toBeGreaterThan(analystPerms.length);
    expect(superAdminPerms.length).toBeGreaterThan(qrManagerPerms.length);
  });

  it('should have analyst with read-only permissions', () => {
    const analystPerms = ROLE_PERMISSIONS[UserRole.ANALYST];
    
    // Should have read permissions
    expect(analystPerms).toContain(Permission.VIEW_DASHBOARD);
    expect(analystPerms).toContain(Permission.VIEW_CUSTOMERS);
    expect(analystPerms).toContain(Permission.READ_USER);
    
    // Should not have write permissions
    expect(analystPerms).not.toContain(Permission.CREATE_USER);
    expect(analystPerms).not.toContain(Permission.DELETE_USER);
    expect(analystPerms).not.toContain(Permission.CREATE_QR);
  });

  it('should have qr_manager with QR-related permissions', () => {
    const qrManagerPerms = ROLE_PERMISSIONS[UserRole.QR_MANAGER];
    
    // Should have QR permissions
    expect(qrManagerPerms).toContain(Permission.CREATE_QR);
    expect(qrManagerPerms).toContain(Permission.READ_QR);
    expect(qrManagerPerms).toContain(Permission.UPDATE_QR);
    expect(qrManagerPerms).toContain(Permission.DELETE_QR);
    
    // Should not have user management permissions
    expect(qrManagerPerms).not.toContain(Permission.CREATE_USER);
    expect(qrManagerPerms).not.toContain(Permission.DELETE_USER);
  });
});