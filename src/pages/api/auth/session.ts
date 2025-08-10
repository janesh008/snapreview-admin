import { NextApiRequest, NextApiResponse } from 'next';
import { AuthService } from '@/lib/auth';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  try {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'No token provided',
      });
    }

    // Verify token
    const payload = AuthService.verifyToken(token);
    if (!payload) {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired token',
      });
    }

    // Get current user data
    const user = await AuthService.getUserById(payload.userId);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found',
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        user,
        token_expires_at: payload.exp ? new Date(payload.exp * 1000).toISOString() : null,
      },
    });
  } catch (error) {
    console.error('Session validation error:', error);
    
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}