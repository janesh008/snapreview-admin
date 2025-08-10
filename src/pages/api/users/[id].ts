import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth } from '@/lib/auth';
import { requirePermissions, Permission, RBACService } from '@/lib/rbac';
import { db } from '@/lib/db';
import { ActivityLogger } from '@/lib/activity-logger';
import { validateRequest } from '@/lib/validation';
import { updateUserSchema } from '@/lib/validation';
import { AuthenticatedApiRequest } from '@/types/api';
import { UserWithRole } from '@/types/database';
import bcrypt from 'bcryptjs';

// GET /api/users/[id] - Get user by ID
async function getUser(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const { id } = req.query;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'User ID is required',
      });
    }

    const query = `
      SELECT 
        u.id,
        u.email,
        u.name,
        u.image,
        u.created_at,
        u.updated_at,
        ur.role
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE u.id = $1 AND u.is_active = true
    `;

    const user = await db.queryOne<UserWithRole>(query, [id]);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found',
      });
    }

    // Check if user can view this user (users can view themselves, admins can view others)
    if (req.user.id !== user.id && !RBACService.hasPermission(req.user.role, Permission.READ_USER)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions to view this user',
      });
    }

    // Log the activity
    await ActivityLogger.logFromRequest(req, 'view_user', 'users', user.id);

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve user',
    });
  }
}

// PUT /api/users/[id] - Update user
async function updateUser(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const { id } = req.query;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'User ID is required',
      });
    }

    const updateData = validateRequest(updateUserSchema, req.body);
    const { email, name, password, role } = updateData;

    // Get existing user
    const existingUser = await db.queryOne<UserWithRole>(
      `SELECT u.id, u.email, u.name, ur.role 
       FROM users u 
       LEFT JOIN user_roles ur ON u.id = ur.user_id 
       WHERE u.id = $1 AND u.is_active = true`,
      [id]
    );

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        error: 'User not found',
      });
    }

    // Check permissions for updating user
    const canUpdateUser = req.user.id === existingUser.id || 
                         RBACService.hasPermission(req.user.role, Permission.UPDATE_USER);
    
    if (!canUpdateUser) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions to update this user',
      });
    }

    // Check role change permissions
    if (role && role !== existingUser.role) {
      if (!RBACService.hasPermission(req.user.role, Permission.MANAGE_ROLES)) {
        return res.status(403).json({
          success: false,
          error: 'Insufficient permissions to change user roles',
        });
      }

      // Check if user can manage both current and new roles
      if (!RBACService.canManageRole(req.user.role, existingUser.role) ||
          !RBACService.canManageRole(req.user.role, role)) {
        return res.status(403).json({
          success: false,
          error: 'Insufficient permissions to change to this role',
        });
      }
    }

    // Check if email is already taken by another user
    if (email && email !== existingUser.email) {
      const emailExists = await db.queryOne<{ id: string }>(
        'SELECT id FROM users WHERE email = $1 AND id != $2',
        [email, id]
      );

      if (emailExists) {
        return res.status(409).json({
          success: false,
          error: 'Email is already taken by another user',
        });
      }
    }

    // Update user in transaction
    const updatedUser = await db.transaction(async (client) => {
      const updateFields: string[] = [];
      const updateParams: any[] = [];
      let paramIndex = 1;

      // Build dynamic update query
      if (name !== undefined) {
        updateFields.push(`name = $${paramIndex++}`);
        updateParams.push(name);
      }

      if (email !== undefined) {
        updateFields.push(`email = $${paramIndex++}`);
        updateParams.push(email);
      }

      if (password !== undefined) {
        const saltRounds = 12;
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        updateFields.push(`password_hash = $${paramIndex++}`);
        updateParams.push(hashedPassword);
      }

      updateFields.push(`updated_at = NOW()`);
      updateParams.push(id); // For WHERE clause

      // Update user table
      if (updateFields.length > 1) { // More than just updated_at
        const userQuery = `
          UPDATE users 
          SET ${updateFields.join(', ')}
          WHERE id = $${paramIndex}
          RETURNING id, email, name, image, created_at, updated_at
        `;
        
        const userResult = await client.query(userQuery, updateParams);
        var updatedUserData = userResult.rows[0];
      } else {
        // If no user fields to update, get current user data
        const userResult = await client.query(
          'SELECT id, email, name, image, created_at, updated_at FROM users WHERE id = $1',
          [id]
        );
        var updatedUserData = userResult.rows[0];
      }

      // Update role if provided
      if (role && role !== existingUser.role) {
        await client.query(
          'UPDATE user_roles SET role = $1, updated_at = NOW() WHERE user_id = $2',
          [role, id]
        );
      }

      return { ...updatedUserData, role: role || existingUser.role };
    });

    // Log the activity
    await ActivityLogger.logFromRequest(req, 'update_user', 'users', id, {
      updated_fields: Object.keys(updateData),
      previous_role: existingUser.role,
      new_role: role || existingUser.role,
    });

    res.status(200).json({
      success: true,
      data: updatedUser,
      message: 'User updated successfully',
    });
  } catch (error) {
    console.error('Update user error:', error);
    
    if (error instanceof Error && error.message.includes('Validation failed')) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to update user',
    });
  }
}

// DELETE /api/users/[id] - Delete user (soft delete)
async function deleteUser(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const { id } = req.query;

    if (!id || typeof id !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'User ID is required',
      });
    }

    // Get existing user
    const existingUser = await db.queryOne<UserWithRole>(
      `SELECT u.id, u.email, u.name, ur.role 
       FROM users u 
       LEFT JOIN user_roles ur ON u.id = ur.user_id 
       WHERE u.id = $1 AND u.is_active = true`,
      [id]
    );

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        error: 'User not found',
      });
    }

    // Prevent self-deletion
    if (req.user.id === existingUser.id) {
      return res.status(400).json({
        success: false,
        error: 'Cannot delete your own account',
      });
    }

    // Check if user can delete this user
    if (!RBACService.canManageRole(req.user.role, existingUser.role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions to delete this user',
      });
    }

    // Soft delete user
    await db.query(
      'UPDATE users SET is_active = false, updated_at = NOW() WHERE id = $1',
      [id]
    );

    // Log the activity
    await ActivityLogger.logFromRequest(req, 'delete_user', 'users', id, {
      deleted_user: { email: existingUser.email, name: existingUser.name, role: existingUser.role }
    });

    res.status(200).json({
      success: true,
      message: 'User deleted successfully',
    });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete user',
    });
  }
}

// Main handler
async function handler(req: NextApiRequest, res: NextApiResponse) {
  const authenticatedReq = req as AuthenticatedApiRequest;

  switch (req.method) {
    case 'GET':
      return getUser(authenticatedReq, res);
    case 'PUT':
      return requirePermissions(Permission.UPDATE_USER)(updateUser)(authenticatedReq, res);
    case 'DELETE':
      return requirePermissions(Permission.DELETE_USER)(deleteUser)(authenticatedReq, res);
    default:
      res.setHeader('Allow', ['GET', 'PUT', 'DELETE']);
      res.status(405).json({
        success: false,
        error: `Method ${req.method} not allowed`,
      });
  }
}

export default withAuth()(handler);