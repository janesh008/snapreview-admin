import { NextApiRequest, NextApiResponse } from 'next';
import { UserManagementService } from '@/lib/user-management';
import { withAuth, UserRole } from '@/lib/auth';
import { requirePermissions, Permission } from '@/lib/rbac';
import { RegisterRequest } from '@/types/api';
import { z } from 'zod';

// Validation schema
const registerSchema = z.object({
  email: z.string().email('Invalid email format'),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['super_admin', 'admin', 'analyst', 'qr_manager']).optional(),
});

async function handler(req: NextApiRequest & { user: any }, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    // Validate input
    const validation = registerSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: validation.error.errors,
      });
    }

    const { email, name, password, role = UserRole.ANALYST }: RegisterRequest = validation.data;

    // Check if the requesting user can assign this role
    if (!UserManagementService.validateRoleAssignment(req.user.role, role as UserRole)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions to assign this role',
      });
    }

    // Create user
    const newUser = await UserManagementService.createUser({
      email,
      name,
      password,
      role: role as UserRole,
      createdBy: req.user.id,
    });

    // Remove sensitive data from response
    const { password_hash, ...userResponse } = newUser as any;

    return res.status(201).json({
      success: true,
      data: userResponse,
      message: 'User created successfully',
    });
  } catch (error) {
    console.error('Registration error:', error);
    
    if ((error as Error).message.includes('already exists')) {
      return res.status(409).json({
        success: false,
        error: (error as Error).message,
      });
    }
    
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}

// Apply authentication and permission middleware
const authHandler = withAuth()(handler);
export default requirePermissions(Permission.CREATE_USER)(authHandler);