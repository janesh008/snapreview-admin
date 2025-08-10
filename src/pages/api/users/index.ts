import { NextApiRequest, NextApiResponse } from 'next';
import { withAuth } from '@/lib/auth';
import { requirePermissions, Permission, RBACService } from '@/lib/rbac';
import { db } from '@/lib/db';
import { ActivityLogger } from '@/lib/activity-logger';
import { validateRequest } from '@/lib/validation';
import { createUserSchema, userFiltersSchema } from '@/lib/validation';
import { AuthenticatedApiRequest } from '@/types/api';
import { UserWithRole } from '@/types/database';
import bcrypt from 'bcryptjs';

// GET /api/users - List users with filtering and pagination
async function getUsers(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const filters = validateRequest(userFiltersSchema, req.query);
    const { page, limit, sort_by, sort_order, name, email, role, created_from, created_to } = filters;

    const offset = (page - 1) * limit;
    const conditions: string[] = ['u.is_active = true'];
    const params: any[] = [];
    let paramIndex = 1;

    // Build WHERE conditions
    if (name) {
      conditions.push(`u.name ILIKE $${paramIndex++}`);
      params.push(`%${name}%`);
    }

    if (email) {
      conditions.push(`u.email ILIKE $${paramIndex++}`);
      params.push(`%${email}%`);
    }

    if (role) {
      conditions.push(`ur.role = $${paramIndex++}`);
      params.push(role);
    }

    if (created_from) {
      conditions.push(`u.created_at >= $${paramIndex++}`);
      params.push(created_from);
    }

    if (created_to) {
      conditions.push(`u.created_at <= $${paramIndex++}`);
      params.push(created_to);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    // Get total count
    const countQuery = `
      SELECT COUNT(DISTINCT u.id) as total
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      ${whereClause}
    `;
    const countResult = await db.queryOne<{ total: string }>(countQuery, params);
    const total = parseInt(countResult?.total || '0');

    // Build ORDER BY clause
    const validSortFields = ['name', 'email', 'created_at', 'updated_at'];
    const sortField = validSortFields.includes(sort_by || '') ? sort_by : 'created_at';
    const orderClause = `ORDER BY u.${sortField} ${sort_order}`;

    // Get paginated results
    const dataQuery = `
      SELECT DISTINCT
        u.id,
        u.email,
        u.name,
        u.image,
        u.created_at,
        u.updated_at,
        ur.role
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      ${whereClause}
      ${orderClause}
      LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;
    
    params.push(limit, offset);
    const users = await db.query<UserWithRole>(dataQuery, params);

    const totalPages = Math.ceil(total / limit);

    // Log the activity
    await ActivityLogger.logFromRequest(req, 'list_users', 'users', undefined, { 
      filters: { name, email, role },
      page,
      limit 
    });

    res.status(200).json({
      success: true,
      data: users,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve users',
    });
  }
}

// POST /api/users - Create new user
async function createUser(req: AuthenticatedApiRequest, res: NextApiResponse) {
  try {
    const userData = validateRequest(createUserSchema, req.body);
    const { email, name, password, role } = userData;

    // Check if user can create users with this role
    if (!RBACService.canManageRole(req.user.role, role)) {
      return res.status(403).json({
        success: false,
        error: `Insufficient permissions to create user with role: ${role}`,
      });
    }

    // Check if email already exists
    const existingUser = await db.queryOne<{ id: string }>(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'User with this email already exists',
      });
    }

    // Hash password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Create user in transaction
    const newUser = await db.transaction(async (client) => {
      // Insert user
      const userQuery = `
        INSERT INTO users (email, name, password_hash, is_active, created_at, updated_at)
        VALUES ($1, $2, $3, true, NOW(), NOW())
        RETURNING id, email, name, created_at, updated_at
      `;
      const userResult = await client.query(userQuery, [email, name, hashedPassword]);
      const user = userResult.rows[0];

      // Insert user role
      const roleQuery = `
        INSERT INTO user_roles (user_id, role, created_at, updated_at)
        VALUES ($1, $2, NOW(), NOW())
      `;
      await client.query(roleQuery, [user.id, role]);

      return { ...user, role };
    });

    // Log the activity
    await ActivityLogger.logFromRequest(req, 'create_user', 'users', newUser.id, {
      created_user: { email: newUser.email, name: newUser.name, role: newUser.role }
    });

    // Return user response (password_hash is not included in the returned user object)
    const userResponse = newUser;

    res.status(201).json({
      success: true,
      data: userResponse,
      message: 'User created successfully',
    });
  } catch (error) {
    console.error('Create user error:', error);
    
    if (error instanceof Error && error.message.includes('Validation failed')) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: error.message,
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to create user',
    });
  }
}

// Main handler
async function handler(req: NextApiRequest, res: NextApiResponse) {
  const authenticatedReq = req as AuthenticatedApiRequest;

  switch (req.method) {
    case 'GET':
      return requirePermissions(Permission.READ_USER)(getUsers)(authenticatedReq, res);
    case 'POST':
      return requirePermissions(Permission.CREATE_USER)(createUser)(authenticatedReq, res);
    default:
      res.setHeader('Allow', ['GET', 'POST']);
      res.status(405).json({
        success: false,
        error: `Method ${req.method} not allowed`,
      });
  }
}

export default withAuth()(handler);