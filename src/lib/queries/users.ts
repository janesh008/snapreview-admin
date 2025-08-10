import { db } from '../db';
import { DatabaseUtils, PaginatedResult } from '../database-utils';
import { User, UserRole, UserWithRole, ActivityLog } from '../../types/database';
import { UserFiltersRequest, CreateUserRequest, UpdateUserRequest } from '../validation';
import bcrypt from 'bcryptjs';

export class UserQueries {
  // Create a new user
  static async create(data: CreateUserRequest): Promise<UserWithRole> {
    const hashedPassword = await bcrypt.hash(data.password, 12);

    return await db.transaction(async (client) => {
      // Create user
      const userQuery = `
        INSERT INTO users (email, name, password_hash)
        VALUES ($1, $2, $3)
        RETURNING *
      `;

      const userResult = await client.query(userQuery, [
        data.email,
        data.name,
        hashedPassword,
      ]);

      if (userResult.rows.length === 0) {
        throw new Error('Failed to create user');
      }

      const user = userResult.rows[0];

      // Create user role
      const roleQuery = `
        INSERT INTO user_roles (user_id, role)
        VALUES ($1, $2)
        RETURNING *
      `;

      const roleResult = await client.query(roleQuery, [user.id, data.role || 'analyst']);

      if (roleResult.rows.length === 0) {
        throw new Error('Failed to create user role');
      }

      return {
        ...user,
        role: roleResult.rows[0].role,
      };
    });
  }

  // Get user by ID with role
  static async getById(id: string): Promise<UserWithRole | null> {
    const query = `
      SELECT 
        u.*,
        ur.role
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE u.id = $1 AND u.is_active = true
    `;

    return await db.queryOne<UserWithRole>(query, [id]);
  }

  // Get user by email with role
  static async getByEmail(email: string): Promise<UserWithRole | null> {
    const query = `
      SELECT 
        u.*,
        ur.role
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE u.email = $1 AND u.is_active = true
    `;

    return await db.queryOne<UserWithRole>(query, [email]);
  }

  // Get paginated list of users with filters
  static async getList(filters: UserFiltersRequest): Promise<PaginatedResult<UserWithRole>> {
    let baseQuery = `
      SELECT 
        u.*,
        ur.role
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE u.is_active = true
    `;

    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    // Apply filters
    if (filters.name) {
      conditions.push(`u.name ILIKE $${paramIndex++}`);
      params.push(`%${filters.name}%`);
    }

    if (filters.email) {
      conditions.push(`u.email ILIKE $${paramIndex++}`);
      params.push(`%${filters.email}%`);
    }

    if (filters.role) {
      conditions.push(`ur.role = $${paramIndex++}`);
      params.push(filters.role);
    }

    if (filters.created_from) {
      conditions.push(`u.created_at >= $${paramIndex++}`);
      params.push(filters.created_from);
    }

    if (filters.created_to) {
      conditions.push(`u.created_at <= $${paramIndex++}`);
      params.push(filters.created_to);
    }

    if (conditions.length > 0) {
      baseQuery += ` AND ${conditions.join(' AND ')}`;
    }

    const paginationOptions = {
      page: filters.page,
      limit: filters.limit,
      sortBy: filters.sort_by || 'u.created_at',
      sortOrder: filters.sort_order,
    };

    return await DatabaseUtils.executePaginatedQuery<UserWithRole>(
      baseQuery,
      params,
      paginationOptions
    );
  }

  // Update user
  static async update(id: string, data: UpdateUserRequest): Promise<UserWithRole | null> {
    return await db.transaction(async (client) => {
      const updates: string[] = [];
      const params: any[] = [];
      let paramIndex = 1;

      // Update user fields
      if (data.email) {
        updates.push(`email = $${paramIndex++}`);
        params.push(data.email);
      }

      if (data.name) {
        updates.push(`name = $${paramIndex++}`);
        params.push(data.name);
      }

      if (data.password) {
        const hashedPassword = await bcrypt.hash(data.password, 12);
        updates.push(`password_hash = $${paramIndex++}`);
        params.push(hashedPassword);
      }

      if (updates.length > 0) {
        updates.push(`updated_at = NOW()`);
        params.push(id);

        const userQuery = `
          UPDATE users 
          SET ${updates.join(', ')}
          WHERE id = $${paramIndex} AND is_active = true
          RETURNING *
        `;

        const userResult = await client.query(userQuery, params);
        if (userResult.rows.length === 0) {
          throw new Error('User not found or update failed');
        }
      }

      // Update role if provided
      if (data.role) {
        const roleQuery = `
          UPDATE user_roles 
          SET role = $1, updated_at = NOW()
          WHERE user_id = $2
          RETURNING *
        `;

        await client.query(roleQuery, [data.role, id]);
      }

      // Get updated user with role
      const finalQuery = `
        SELECT 
          u.*,
          ur.role
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        WHERE u.id = $1 AND u.is_active = true
      `;

      const result = await client.query(finalQuery, [id]);
      return result.rows.length > 0 ? result.rows[0] : null;
    });
  }

  // Soft delete user (deactivate)
  static async delete(id: string): Promise<boolean> {
    const query = `
      UPDATE users 
      SET is_active = false, updated_at = NOW()
      WHERE id = $1 AND is_active = true
    `;

    const result = await db.query(query, [id]);
    return result.length > 0;
  }

  // Verify user password
  static async verifyPassword(email: string, password: string): Promise<UserWithRole | null> {
    const user = await this.getByEmail(email);
    if (!user || !user.password_hash) {
      return null;
    }

    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return null;
    }

    // Remove password hash from returned user
    const { password_hash, ...userWithoutPassword } = user;
    return userWithoutPassword as UserWithRole;
  }

  // Change user password
  static async changePassword(id: string, oldPassword: string, newPassword: string): Promise<boolean> {
    const user = await db.queryOne<User>('SELECT * FROM users WHERE id = $1 AND is_active = true', [id]);
    if (!user || !user.password_hash) {
      return false;
    }

    const isValidOldPassword = await bcrypt.compare(oldPassword, user.password_hash);
    if (!isValidOldPassword) {
      return false;
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 12);
    const query = `
      UPDATE users 
      SET password_hash = $1, updated_at = NOW()
      WHERE id = $2
    `;

    const result = await db.query(query, [hashedNewPassword, id]);
    return result.length > 0;
  }

  // Get user role
  static async getUserRole(userId: string): Promise<UserRole | null> {
    const query = 'SELECT * FROM user_roles WHERE user_id = $1';
    return await db.queryOne<UserRole>(query, [userId]);
  }

  // Update user role
  static async updateUserRole(userId: string, role: UserRole['role']): Promise<UserRole | null> {
    const query = `
      UPDATE user_roles 
      SET role = $1, updated_at = NOW()
      WHERE user_id = $2
      RETURNING *
    `;

    return await db.queryOne<UserRole>(query, [role, userId]);
  }

  // Get users by role
  static async getByRole(role: UserRole['role']): Promise<UserWithRole[]> {
    const query = `
      SELECT 
        u.*,
        ur.role
      FROM users u
      INNER JOIN user_roles ur ON u.id = ur.user_id
      WHERE ur.role = $1 AND u.is_active = true
      ORDER BY u.created_at DESC
    `;

    return await db.query<UserWithRole>(query, [role]);
  }

  // Check if email exists
  static async emailExists(email: string, excludeUserId?: string): Promise<boolean> {
    let query = 'SELECT 1 FROM users WHERE email = $1 AND is_active = true';
    const params: any[] = [email];

    if (excludeUserId) {
      query += ' AND id != $2';
      params.push(excludeUserId);
    }

    const result = await db.queryOne(query, params);
    return !!result;
  }

  // Get user statistics
  static async getStatistics(): Promise<{
    total_users: number;
    active_users: number;
    users_by_role: Record<string, number>;
    new_users_this_month: number;
  }> {
    const statsQuery = `
      SELECT 
        COUNT(*) as total_users,
        COUNT(*) FILTER (WHERE is_active = true) as active_users,
        COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE - INTERVAL '30 days') as new_users_this_month
      FROM users
    `;

    const roleStatsQuery = `
      SELECT 
        ur.role,
        COUNT(*) as count
      FROM user_roles ur
      INNER JOIN users u ON ur.user_id = u.id
      WHERE u.is_active = true
      GROUP BY ur.role
    `;

    const [stats, roleStats] = await Promise.all([
      db.queryOne<{
        total_users: string;
        active_users: string;
        new_users_this_month: string;
      }>(statsQuery),
      db.query<{ role: string; count: string }>(roleStatsQuery),
    ]);

    const usersByRole: Record<string, number> = {};
    roleStats.forEach(row => {
      usersByRole[row.role] = parseInt(row.count);
    });

    return {
      total_users: parseInt(stats?.total_users || '0'),
      active_users: parseInt(stats?.active_users || '0'),
      users_by_role: usersByRole,
      new_users_this_month: parseInt(stats?.new_users_this_month || '0'),
    };
  }

  // Log user activity
  static async logActivity(
    userId: string,
    action: string,
    resourceType: string,
    resourceId?: string,
    details?: any,
    ipAddress?: string,
    userAgent?: string
  ): Promise<ActivityLog> {
    const query = `
      INSERT INTO activity_logs (user_id, action, resource_type, resource_id, details, ip_address, user_agent)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const result = await db.queryOne<ActivityLog>(query, [
      userId,
      action,
      resourceType,
      resourceId,
      details ? JSON.stringify(details) : null,
      ipAddress,
      userAgent,
    ]);

    if (!result) {
      throw new Error('Failed to log activity');
    }

    return result;
  }

  // Get user activity history
  static async getActivityHistory(
    userId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<ActivityLog[]> {
    const query = `
      SELECT * FROM activity_logs 
      WHERE user_id = $1 
      ORDER BY created_at DESC 
      LIMIT $2 OFFSET $3
    `;

    return await db.query<ActivityLog>(query, [userId, limit, offset]);
  }

  // Get recent activity across all users (for admin)
  static async getRecentActivity(limit: number = 100): Promise<(ActivityLog & { user_name: string })[]> {
    const query = `
      SELECT 
        al.*,
        u.name as user_name
      FROM activity_logs al
      INNER JOIN users u ON al.user_id = u.id
      ORDER BY al.created_at DESC
      LIMIT $1
    `;

    return await db.query<ActivityLog & { user_name: string }>(query, [limit]);
  }

  // Bulk deactivate users
  static async bulkDeactivate(userIds: string[]): Promise<number> {
    if (userIds.length === 0) return 0;

    const placeholders = userIds.map((_, index) => `$${index + 1}`).join(', ');
    const query = `
      UPDATE users 
      SET is_active = false, updated_at = NOW()
      WHERE id IN (${placeholders}) AND is_active = true
    `;

    const result = await db.query(query, userIds);
    return result.length;
  }

  // Reactivate user
  static async reactivate(id: string): Promise<boolean> {
    const query = `
      UPDATE users 
      SET is_active = true, updated_at = NOW()
      WHERE id = $1
    `;

    const result = await db.query(query, [id]);
    return result.length > 0;
  }

  // Search users by name or email
  static async search(searchTerm: string, limit: number = 20): Promise<UserWithRole[]> {
    const query = `
      SELECT 
        u.*,
        ur.role
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE u.is_active = true 
        AND (u.name ILIKE $1 OR u.email ILIKE $1)
      ORDER BY u.name
      LIMIT $2
    `;

    return await db.query<UserWithRole>(query, [`%${searchTerm}%`, limit]);
  }
}