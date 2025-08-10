import { NextApiRequest, NextApiResponse } from 'next';
import { AuthService } from '@/lib/auth';
import { UserManagementService } from '@/lib/user-management';
import { authRateLimit } from '@/lib/rate-limit';
import { LoginRequest, LoginResponse } from '@/types/api';
import { z } from 'zod';

// Validation schema
const loginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(1, 'Password is required'),
});

async function loginHandler(req: NextApiRequest, res: NextApiResponse<LoginResponse>) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    // Validate input
    const validation = loginSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: validation.error.errors,
      } as any);
    }

    const { email, password }: LoginRequest = validation.data;

    // Authenticate user
    const result = await AuthService.authenticate(email, password);
    
    if (!result) {
      // Log failed login attempt
      try {
        const user = await AuthService.getUserByEmail(email);
        if (user) {
          await UserManagementService.logActivity({
            userId: user.id,
            action: 'LOGIN_FAILED',
            resourceType: 'auth',
            details: { email, reason: 'invalid_password' },
            ipAddress: req.socket.remoteAddress,
            userAgent: req.headers['user-agent'],
          });
        }
      } catch (logError) {
        console.error('Failed to log login attempt:', logError);
      }

      return res.status(401).json({
        success: false,
        error: 'Invalid email or password',
      });
    }

    // Log successful login
    await UserManagementService.logActivity({
      userId: result.user.id,
      action: 'LOGIN_SUCCESS',
      resourceType: 'auth',
      details: { email },
      ipAddress: req.socket.remoteAddress,
      userAgent: req.headers['user-agent'],
    });

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Login error:', error);
    
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}

// Apply rate limiting middleware
export default authRateLimit(loginHandler);