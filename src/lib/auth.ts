import { NextApiRequest, NextApiResponse } from 'next';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { db } from './db';

// JWT configuration
const JWT_SECRET = process.env.NEXTAUTH_SECRET || 'fallback-secret';
const JWT_EXPIRES_IN = '24h';

// User roles enum
export enum UserRole {
  SUPER_ADMIN = 'super_admin',
  ADMIN = 'admin',
  ANALYST = 'analyst',
  QR_MANAGER = 'qr_manager',
}

// User interface
export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

// JWT payload interface
export interface JWTPayload {
  userId: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

// Authentication utilities
export class AuthService {
  // Hash password
  static async hashPassword(password: string): Promise<string> {
    const saltRounds = 12;
    return bcrypt.hash(password, saltRounds);
  }

  // Verify password
  static async verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(password, hashedPassword);
  }

  // Generate JWT token
  static generateToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
    return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
  }

  // Verify JWT token
  static verifyToken(token: string): JWTPayload | null {
    try {
      return jwt.verify(token, JWT_SECRET) as JWTPayload;
    } catch (error) {
      console.error('JWT verification failed:', error);
      return null;
    }
  }

  // Get user by email
  static async getUserByEmail(email: string): Promise<User | null> {
    const query = `
      SELECT u.id, u.email, u.name, ur.role, u.created_at, u.updated_at
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE u.email = $1
    `;
    return db.queryOne<User>(query, [email]);
  }

  // Get user by ID
  static async getUserById(id: string): Promise<User | null> {
    const query = `
      SELECT u.id, u.email, u.name, ur.role, u.created_at, u.updated_at
      FROM users u
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      WHERE u.id = $1
    `;
    return db.queryOne<User>(query, [id]);
  }

  // Create new user
  static async createUser(email: string, name: string, password: string, role: UserRole = UserRole.ANALYST): Promise<User> {
    const hashedPassword = await this.hashPassword(password);
    
    return db.transaction(async (client) => {
      // Insert user
      const userQuery = `
        INSERT INTO users (email, name, password, created_at, updated_at)
        VALUES ($1, $2, $3, NOW(), NOW())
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
  }

  // Authenticate user
  static async authenticate(email: string, password: string): Promise<{ user: User; token: string } | null> {
    const user = await this.getUserByEmail(email);
    if (!user) return null;

    // Get password hash
    const passwordQuery = 'SELECT password FROM users WHERE id = $1';
    const passwordResult = await db.queryOne<{ password: string }>(passwordQuery, [user.id]);
    
    if (!passwordResult || !passwordResult.password || !await this.verifyPassword(password, passwordResult.password)) {
      return null;
    }

    const token = this.generateToken({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    return { user, token };
  }
}

// Authentication middleware
export function withAuth(roles?: UserRole[]) {
  return function (handler: (req: NextApiRequest & { user: User }, res: NextApiResponse) => Promise<void>) {
    return async (req: NextApiRequest, res: NextApiResponse) => {
      try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
          return res.status(401).json({ success: false, error: 'No token provided' });
        }

        const payload = AuthService.verifyToken(token);
        if (!payload) {
          return res.status(401).json({ success: false, error: 'Invalid token' });
        }

        const user = await AuthService.getUserById(payload.userId);
        if (!user) {
          return res.status(401).json({ success: false, error: 'User not found' });
        }

        // Check role permissions
        if (roles && !roles.includes(user.role)) {
          return res.status(403).json({ success: false, error: 'Insufficient permissions' });
        }

        // Add user to request object
        (req as any).user = user;

        return handler(req as NextApiRequest & { user: User }, res);
      } catch (error) {
        console.error('Auth middleware error:', error);
        return res.status(500).json({ success: false, error: 'Internal server error' });
      }
    };
  };
}

// Alternative auth middleware that doesn't require roles parameter
export function authenticate() {
  return withAuth();
}