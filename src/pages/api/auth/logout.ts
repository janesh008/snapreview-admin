import { NextApiRequest, NextApiResponse } from 'next';
import { UserManagementService } from '@/lib/user-management';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    // Get user info from token if available for logging
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (token) {
      // Log logout activity if we can identify the user
      const { AuthService } = await import('@/lib/auth');
      const payload = AuthService.verifyToken(token);
      
      if (payload) {
        await UserManagementService.logActivity({
          userId: payload.userId,
          action: 'LOGOUT',
          resourceType: 'auth',
          ipAddress: req.socket.remoteAddress,
          userAgent: req.headers['user-agent'],
        });
      }
    }

    // Since we're using JWT tokens (stateless), logout is handled client-side
    // by removing the token. We just acknowledge the logout request.
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    console.error('Logout error:', error);
    
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}