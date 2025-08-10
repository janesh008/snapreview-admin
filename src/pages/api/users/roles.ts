import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth } from '@/lib/auth';
import { requirePermissions, Permission, RBACService, ROLE_PERMISSIONS } from '@/lib/rbac';
import { db } from '@/lib/db';
import { ActivityLogger } from '@/lib/activity-logger';
import { AuthenticatedApiRequest } from '@/types/api';
import { UserRole } from '@/lib/auth';

// GET /api/users/roles - Get available roles and permissions
async function getRoles(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    // Get role statistics
    const roleStatsQuery = `
      SELECT 
        ur.role,
        COUNT(*) as user_count
      FROM user_roles ur
      JOIN users u ON ur.user_id = u.id
      WHERE u.is_active = true
      GROUP BY ur.role
      ORDER BY ur.role
    `;
    
    const roleStats = await db.query<{ role: string; user_count: string }>(roleStatsQuery);

    // Build roles information
    const roles = Object.values(UserRole).map(role => {
      const stats = roleStats.find(s => s.role === role);
      return {
        role,
        user_count: parseInt(stats?.user_count || '0'),
        permissions: RBACService.getRolePermissions(role),
        can_manage: RBACService.canManageRole(req.user.role, role),
      };
    });

    // Log the activity
    await ActivityLogger.logFromRequest(req, 'view_roles', 'roles');

    res.status(200).json({
      success: true,
      data: {
        roles,
        current_user_role: req.user.role,
        current_user_permissions: RBACService.getRolePermissions(req.user.role),
      },
    });
  } catch (error) {
    console.error('Get roles error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve roles',
    });
  }
}

// POST /api/users/roles - Assign role to user
async function assignRole(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const { user_id, role } = req.body;

    if (!user_id || !role) {
      return res.status(400).json({
        success: false,
        error: 'User ID and role are required',
      });
    }

    // Validate role
    if (!Object.values(UserRole).includes(role)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid role specified',
      });
    }

    // Get target user
    const targetUser = await db.queryOne<{ id: string; email: string; name: string; role: string }>(
      `SELECT u.id, u.email, u.name, ur.role 
       FROM users u 
       LEFT JOIN user_roles ur ON u.id = ur.user_id 
       WHERE u.id = $1 AND u.is_active = true`,
      [user_id]
    );

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        error: 'User not found',
      });
    }

    // Check if user can manage both current and new roles
    if (!RBACService.canManageRole(req.user.role, targetUser.role) ||
        !RBACService.canManageRole(req.user.role, role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions to assign this role',
      });
    }

    // Prevent changing own role
    if (req.user.id === user_id) {
      return res.status(400).json({
        success: false,
        error: 'Cannot change your own role',
      });
    }

    // Update role
    await db.query(
      `UPDATE user_roles 
       SET role = $1, updated_at = NOW() 
       WHERE user_id = $2`,
      [role, user_id]
    );

    // Log the activity
    await ActivityLogger.logFromRequest(req, 'assign_role', 'users', user_id, {
      target_user: { email: targetUser.email, name: targetUser.name },
      previous_role: targetUser.role,
      new_role: role,
    });

    res.status(200).json({
      success: true,
      message: 'Role assigned successfully',
      data: {
        user_id,
        previous_role: targetUser.role,
        new_role: role,
      },
    });
  } catch (error) {
    console.error('Assign role error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to assign role',
    });
  }
}

// Main handler
async function handler(req: NextApiRequest, res: NextApiResponse) {
  const authenticatedReq = req as AuthenticatedApiRequest;

  switch (req.method) {
    case 'GET':
      return requirePermissions(Permission.READ_USER)(getRoles)(authenticatedReq, res);
    case 'POST':
      return requirePermissions(Permission.MANAGE_ROLES)(assignRole)(authenticatedReq, res);
    default:
      res.setHeader('Allow', ['GET', 'POST']);
      res.status(405).json({
        success: false,
        error: `Method ${req.method} not allowed`,
      });
  }
}

export default withAuth()(handler);