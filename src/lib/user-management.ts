import { db } from './db';
import { UserRole, AuthService } from './auth';
import { UserWithRole, ActivityLog } from '@/types/database';
import { DatabaseUtils, PaginationOptions, PaginatedResult } from './database-utils';

// User management service
export class UserManagementService {
  // Get all users with pagination and filtering
  static async getUsers(options: {
    pagination: PaginationOptions;
    search?: string;
    role?: UserRole;
    includeInactive?: boolean;
  }): Promise<PaginatedResult<UserWithRole>> {
    const { pagination, search, role, includeInactive = false } = options;
    
    let baseQuery = `
      SELECT u.id, u.email, u.name, u.image, u.created_at, u.updated_at,
             ur.role, u.is_active
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE 1=1
    `;
    
    const params: any[] = [];
    let paramIndex = 1;

    // Add search filter
    if (search) {
      const { condition, params: searchParams } = DatabaseUtils.buildSearchConditions(
        ['u.name', 'u.email'],
        search,
        paramIndex
      );
      if (condition) {
        baseQuery += ` AND ${condition}`;
        params.push(...searchParams);
        paramIndex += searchParams.length;
      }
    }

    // Add role filter
    if (role) {
      baseQuery += ` AND ur.role = $${paramIndex++}`;
      params.push(role);
    }

    // Add active filter
    if (!includeInactive) {
      baseQuery += ` AND u.is_active = true`;
    }

    return DatabaseUtils.executePaginatedQuery<UserWithRole>(
      baseQuery,
      params,
      pagination
    );
  }

  // Get user by ID with role
  static async getUserById(id: string): Promise<UserWithRole | null> {
    const query = `
      SELECT u.id, u.email, u.name, u.image, u.created_at, u.updated_at,
             ur.role, u.is_active
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE u.id = $1
    `;
    
    return db.queryOne<UserWithRole>(query, [id]);
  }

  // Create new user with role
  static async createUser(data: {
    email: string;
    name: string;
    password: string;
    role: UserRole;
    createdBy: string;
  }): Promise<UserWithRole> {
    const { email, name, password, role, createdBy } = data;

    // Check if email already exists
    const existingUser = await AuthService.getUserByEmail(email);
    if (existingUser) {
      throw new Error('User with this email already exists');
    }

    const user = await AuthService.createUser(email, name, password, role);

    // Log the activity
    await this.logActivity({
      userId: createdBy,
      action: 'CREATE_USER',
      resourceType: 'user',
      resourceId: user.id,
      details: { email, name, role },
    });

    return user;
  }

  // Update user
  static async updateUser(
    id: string,
    data: {
      name?: string;
      email?: string;
      role?: UserRole;
      isActive?: boolean;
    },
    updatedBy: string
  ): Promise<UserWithRole> {
    const { name, email, role, isActive } = data;
    
    return db.transaction(async (client) => {
      const updates: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;

      // Build update query for users table
      if (name !== undefined) {
        updates.push(`name = $${paramIndex++}`);
        params.push(name);
      }
      
      if (email !== undefined) {
        updates.push(`email = $${paramIndex++}`);
        params.push(email);
      }
      
      if (isActive !== undefined) {
        updates.push(`is_active = $${paramIndex++}`);
        params.push(isActive);
      }

      updates.push(`updated_at = NOW()`);

      if (updates.length > 0) {
        const userQuery = `
          UPDATE users 
          SET ${updates.join(', ')}
          WHERE id = $${paramIndex}
          RETURNING id, email, name, image, created_at, updated_at, is_active
        `;
        params.push(id);
        
        await client.query(userQuery, params);
      }

      // Update role if provided
      if (role !== undefined) {
        const roleQuery = `
          INSERT INTO user_roles (user_id, role, created_at, updated_at)
          VALUES ($1, $2, NOW(), NOW())
          ON CONFLICT (user_id) 
          DO UPDATE SET role = $2, updated_at = NOW()
        `;
        await client.query(roleQuery, [id, role]);
      }

      // Get updated user
      const updatedUserQuery = `
        SELECT u.id, u.email, u.name, u.image, u.created_at, u.updated_at,
               ur.role, u.is_active
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        WHERE u.id = $1
      `;
      const result = await client.query(updatedUserQuery, [id]);
      const updatedUser = result.rows[0];

      // Log the activity
      await this.logActivity({
        userId: updatedBy,
        action: 'UPDATE_USER',
        resourceType: 'user',
        resourceId: id,
        details: data,
      });

      return updatedUser;
    });
  }

  // Delete user (soft delete)
  static async deleteUser(id: string, deletedBy: string): Promise<void> {
    const query = `
      UPDATE users 
      SET is_active = false, updated_at = NOW()
      WHERE id = $1
    `;
    
    await db.query(query, [id]);

    // Log the activity
    await this.logActivity({
      userId: deletedBy,
      action: 'DELETE_USER',
      resourceType: 'user',
      resourceId: id,
      details: { soft_delete: true },
    });
  }

  // Change user password
  static async changePassword(
    id: string,
    newPassword: string,
    changedBy: string
  ): Promise<void> {
    const hashedPassword = await AuthService.hashPassword(newPassword);
    
    const query = `
      UPDATE users 
      SET password_hash = $1, updated_at = NOW()
      WHERE id = $2
    `;
    
    await db.query(query, [hashedPassword, id]);

    // Log the activity
    await this.logActivity({
      userId: changedBy,
      action: 'CHANGE_PASSWORD',
      resourceType: 'user',
      resourceId: id,
      details: { password_changed: true },
    });
  }

  // Get user activity logs
  static async getUserActivityLogs(
    userId: string,
    options: PaginationOptions
  ): Promise<PaginatedResult<ActivityLog>> {
    const baseQuery = `
      SELECT al.id, al.user_id, al.action, al.resource_type, al.resource_id,
             al.details, al.ip_address, al.user_agent, al.created_at,
             u.name as user_name, u.email as user_email
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.user_id = $1
    `;

    return DatabaseUtils.executePaginatedQuery<ActivityLog>(
      baseQuery,
      [userId],
      options
    );
  }

  // Get all activity logs with filtering
  static async getActivityLogs(options: {
    pagination: PaginationOptions;
    userId?: string;
    action?: string;
    resourceType?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<PaginatedResult<ActivityLog>> {
    const { pagination, userId, action, resourceType, dateFrom, dateTo } = options;
    
    let baseQuery = `
      SELECT al.id, al.user_id, al.action, al.resource_type, al.resource_id,
             al.details, al.ip_address, al.user_agent, al.created_at,
             u.name as user_name, u.email as user_email
      FROM activity_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE 1=1
    `;
    
    const params: any[] = [];
    let paramIndex = 1;

    // Add filters
    if (userId) {
      baseQuery += ` AND al.user_id = $${paramIndex++}`;
      params.push(userId);
    }

    if (action) {
      baseQuery += ` AND al.action = $${paramIndex++}`;
      params.push(action);
    }

    if (resourceType) {
      baseQuery += ` AND al.resource_type = $${paramIndex++}`;
      params.push(resourceType);
    }

    if (dateFrom) {
      baseQuery += ` AND al.created_at >= $${paramIndex++}`;
      params.push(dateFrom);
    }

    if (dateTo) {
      baseQuery += ` AND al.created_at <= $${paramIndex++}`;
      params.push(dateTo);
    }

    return DatabaseUtils.executePaginatedQuery<ActivityLog>(
      baseQuery,
      params,
      pagination
    );
  }

  // Log user activity
  static async logActivity(data: {
    userId: string;
    action: string;
    resourceType: string;
    resourceId?: string;
    details?: any;
    ipAddress?: string;
    userAgent?: string;
  }): Promise<void> {
    const {
      userId,
      action,
      resourceType,
      resourceId,
      details,
      ipAddress,
      userAgent,
    } = data;

    const query = `
      INSERT INTO activity_logs (
        user_id, action, resource_type, resource_id, details,
        ip_address, user_agent, created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
    `;

    await db.query(query, [
      userId,
      action,
      resourceType,
      resourceId,
      details ? JSON.stringify(details) : null,
      ipAddress,
      userAgent,
    ]);
  }

  // Get user statistics
  static async getUserStats(): Promise<{
    total: number;
    active: number;
    inactive: number;
    byRole: Record<UserRole, number>;
  }> {
    const queries = [
      // Total users
      'SELECT COUNT(*) as count FROM users',
      // Active users
      'SELECT COUNT(*) as count FROM users WHERE is_active = true',
      // Inactive users
      'SELECT COUNT(*) as count FROM users WHERE is_active = false',
      // Users by role
      `SELECT ur.role, COUNT(*) as count 
       FROM user_roles ur 
       JOIN users u ON ur.user_id = u.id 
       WHERE u.is_active = true 
       GROUP BY ur.role`,
    ];

    const [totalResult, activeResult, inactiveResult, roleResult] = await Promise.all([
      db.queryOne<{ count: string }>(queries[0]),
      db.queryOne<{ count: string }>(queries[1]),
      db.queryOne<{ count: string }>(queries[2]),
      db.query<{ role: UserRole; count: string }>(queries[3]),
    ]);

    const byRole: Record<UserRole, number> = {
      [UserRole.SUPER_ADMIN]: 0,
      [UserRole.ADMIN]: 0,
      [UserRole.ANALYST]: 0,
      [UserRole.QR_MANAGER]: 0,
    };

    roleResult.forEach(row => {
      byRole[row.role] = parseInt(row.count);
    });

    return {
      total: parseInt(totalResult?.count || '0'),
      active: parseInt(activeResult?.count || '0'),
      inactive: parseInt(inactiveResult?.count || '0'),
      byRole,
    };
  }

  // Validate user permissions for role assignment
  static validateRoleAssignment(
    performerRole: UserRole,
    targetRole: UserRole
  ): boolean {
    // Super admin can assign any role
    if (performerRole === UserRole.SUPER_ADMIN) {
      return true;
    }

    // Admin can assign analyst and qr_manager roles
    if (performerRole === UserRole.ADMIN) {
      return [UserRole.ANALYST, UserRole.QR_MANAGER].includes(targetRole);
    }

    // Other roles cannot assign roles
    return false;
  }
}