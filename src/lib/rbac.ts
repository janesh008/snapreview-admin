import { NextApiRequest, NextApiResponse } from 'next';
import { UserRole, User } from './auth';
import { AuthenticatedApiRequest } from '@/types/api';

// Permission definitions
export enum Permission {
  // Dashboard permissions
  VIEW_DASHBOARD = 'view_dashboard',
  
  // User management permissions
  CREATE_USER = 'create_user',
  READ_USER = 'read_user',
  UPDATE_USER = 'update_user',
  DELETE_USER = 'delete_user',
  MANAGE_ROLES = 'manage_roles',
  
  // QR Code permissions
  CREATE_QR = 'create_qr',
  READ_QR = 'read_qr',
  UPDATE_QR = 'update_qr',
  DELETE_QR = 'delete_qr',
  BULK_GENERATE_QR = 'bulk_generate_qr',
  BULK_IMPORT_QR = 'bulk_import_qr',
  
  // Customer analytics permissions
  VIEW_CUSTOMERS = 'view_customers',
  VIEW_CUSTOMER_ANALYTICS = 'view_customer_analytics',
  EXPORT_CUSTOMER_DATA = 'export_customer_data',
  
  // System permissions
  VIEW_AUDIT_LOGS = 'view_audit_logs',
  MANAGE_SYSTEM_SETTINGS = 'manage_system_settings',
}

// Role-based permission mapping
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  [UserRole.SUPER_ADMIN]: [
    // All permissions
    Permission.VIEW_DASHBOARD,
    Permission.CREATE_USER,
    Permission.READ_USER,
    Permission.UPDATE_USER,
    Permission.DELETE_USER,
    Permission.MANAGE_ROLES,
    Permission.CREATE_QR,
    Permission.READ_QR,
    Permission.UPDATE_QR,
    Permission.DELETE_QR,
    Permission.BULK_GENERATE_QR,
    Permission.BULK_IMPORT_QR,
    Permission.VIEW_CUSTOMERS,
    Permission.VIEW_CUSTOMER_ANALYTICS,
    Permission.EXPORT_CUSTOMER_DATA,
    Permission.VIEW_AUDIT_LOGS,
    Permission.MANAGE_SYSTEM_SETTINGS,
  ],
  [UserRole.ADMIN]: [
    Permission.VIEW_DASHBOARD,
    Permission.CREATE_USER,
    Permission.READ_USER,
    Permission.UPDATE_USER,
    Permission.CREATE_QR,
    Permission.READ_QR,
    Permission.UPDATE_QR,
    Permission.DELETE_QR,
    Permission.BULK_GENERATE_QR,
    Permission.BULK_IMPORT_QR,
    Permission.VIEW_CUSTOMERS,
    Permission.VIEW_CUSTOMER_ANALYTICS,
    Permission.EXPORT_CUSTOMER_DATA,
    Permission.VIEW_AUDIT_LOGS,
  ],
  [UserRole.ANALYST]: [
    Permission.VIEW_DASHBOARD,
    Permission.READ_USER,
    Permission.READ_QR,
    Permission.VIEW_CUSTOMERS,
    Permission.VIEW_CUSTOMER_ANALYTICS,
    Permission.EXPORT_CUSTOMER_DATA,
  ],
  [UserRole.QR_MANAGER]: [
    Permission.VIEW_DASHBOARD,
    Permission.READ_USER,
    Permission.CREATE_QR,
    Permission.READ_QR,
    Permission.UPDATE_QR,
    Permission.DELETE_QR,
    Permission.BULK_GENERATE_QR,
    Permission.BULK_IMPORT_QR,
    Permission.VIEW_CUSTOMERS,
  ],
};

// RBAC utility class
export class RBACService {
  // Check if user has specific permission
  static hasPermission(userRole: UserRole, permission: Permission): boolean {
    const rolePermissions = ROLE_PERMISSIONS[userRole];
    return rolePermissions.includes(permission);
  }

  // Check if user has any of the specified permissions
  static hasAnyPermission(userRole: UserRole, permissions: Permission[]): boolean {
    return permissions.some(permission => this.hasPermission(userRole, permission));
  }

  // Check if user has all specified permissions
  static hasAllPermissions(userRole: UserRole, permissions: Permission[]): boolean {
    return permissions.every(permission => this.hasPermission(userRole, permission));
  }

  // Get all permissions for a role
  static getRolePermissions(userRole: UserRole): Permission[] {
    return ROLE_PERMISSIONS[userRole] || [];
  }

  // Check if role can manage another role
  static canManageRole(managerRole: UserRole, targetRole: UserRole): boolean {
    // Super admin can manage all roles
    if (managerRole === UserRole.SUPER_ADMIN) {
      return true;
    }

    // Admin can manage analyst and qr_manager roles
    if (managerRole === UserRole.ADMIN) {
      return [UserRole.ANALYST, UserRole.QR_MANAGER].includes(targetRole);
    }

    // Other roles cannot manage roles
    return false;
  }

  // Validate role hierarchy for user operations
  static validateRoleHierarchy(performerRole: UserRole, targetRole: UserRole): boolean {
    const roleHierarchy = {
      [UserRole.SUPER_ADMIN]: 4,
      [UserRole.ADMIN]: 3,
      [UserRole.ANALYST]: 2,
      [UserRole.QR_MANAGER]: 2,
    };

    return roleHierarchy[performerRole] >= roleHierarchy[targetRole];
  }
}

// Permission-based middleware
export function requirePermissions(permissions: Permission | Permission[]) {
  const permissionArray = Array.isArray(permissions) ? permissions : [permissions];
  
  return function (
    handler: (req: AuthenticatedApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      const authenticatedReq = req as AuthenticatedApiRequest;
      
      // Check if user exists (should be set by auth middleware)
      if (!authenticatedReq.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
      }

      // Check permissions
      const hasPermission = RBACService.hasAnyPermission(
        authenticatedReq.user.role as UserRole,
        permissionArray
      );

      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          error: 'Insufficient permissions',
          required_permissions: permissionArray,
        });
      }

      return handler(authenticatedReq, res);
    };
  };
}

// Role-based middleware (backward compatibility)
export function requireRoles(roles: UserRole | UserRole[]) {
  const roleArray = Array.isArray(roles) ? roles : [roles];
  
  return function (
    handler: (req: AuthenticatedApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      const authenticatedReq = req as AuthenticatedApiRequest;
      
      // Check if user exists (should be set by auth middleware)
      if (!authenticatedReq.user) {
        return res.status(401).json({
          success: false,
          error: 'Authentication required',
        });
      }

      // Check roles
      if (!roleArray.includes(authenticatedReq.user.role as UserRole)) {
        return res.status(403).json({
          success: false,
          error: 'Insufficient permissions',
          required_roles: roleArray,
        });
      }

      return handler(authenticatedReq, res);
    };
  };
}

// Combined auth + permission middleware
export function withAuthAndPermissions(permissions: Permission | Permission[]) {
  return function (
    handler: (req: AuthenticatedApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    const permissionMiddleware = requirePermissions(permissions);
    const permissionHandler = permissionMiddleware(handler);
    
    // This will be used with the auth middleware
    return permissionHandler;
  };
}

// Utility to check resource ownership
export function requireResourceOwnership(
  getResourceOwnerId: (req: AuthenticatedApiRequest) => Promise<string | null>
) {
  return function (
    handler: (req: AuthenticatedApiRequest, res: NextApiResponse) => Promise<void>
  ) {
    return async (req: AuthenticatedApiRequest, res: NextApiResponse) => {
      // Super admins can access any resource
      if (req.user.role === UserRole.SUPER_ADMIN) {
        return handler(req, res);
      }

      try {
        const resourceOwnerId = await getResourceOwnerId(req);
        
        // If resource has no owner or user is the owner, allow access
        if (!resourceOwnerId || resourceOwnerId === req.user.id) {
          return handler(req, res);
        }

        return res.status(403).json({
          success: false,
          error: 'Access denied: insufficient permissions for this resource',
        });
      } catch (error) {
        console.error('Resource ownership check failed:', error);
        return res.status(500).json({
          success: false,
          error: 'Internal server error',
        });
      }
    };
  };
}