import { AuthService, UserRole } from '../lib/auth';
import { db } from '../lib/db';

// Mock the database
jest.mock('../lib/db');
const mockDb = db as jest.Mocked<typeof db>;

describe('AuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('hashPassword', () => {
    it('should hash password correctly', async () => {
      const password = 'testpassword123';
      const hashedPassword = await AuthService.hashPassword(password);
      
      expect(hashedPassword).toBeDefined();
      expect(hashedPassword).not.toBe(password);
      expect(hashedPassword.length).toBeGreaterThan(50);
    });
  });

  describe('verifyPassword', () => {
    it('should verify correct password', async () => {
      const password = 'testpassword123';
      const hashedPassword = await AuthService.hashPassword(password);
      
      const isValid = await AuthService.verifyPassword(password, hashedPassword);
      expect(isValid).toBe(true);
    });

    it('should reject incorrect password', async () => {
      const password = 'testpassword123';
      const wrongPassword = 'wrongpassword';
      const hashedPassword = await AuthService.hashPassword(password);
      
      const isValid = await AuthService.verifyPassword(wrongPassword, hashedPassword);
      expect(isValid).toBe(false);
    });
  });

  describe('generateToken', () => {
    it('should generate valid JWT token', () => {
      const payload = {
        userId: 'test-user-id',
        email: 'test@example.com',
        role: UserRole.ADMIN,
      };

      const token = AuthService.generateToken(payload);
      
      expect(token).toBeDefined();
      expect(typeof token).toBe('string');
      expect(token.split('.')).toHaveLength(3); // JWT has 3 parts
    });
  });

  describe('verifyToken', () => {
    it('should verify valid token', () => {
      const payload = {
        userId: 'test-user-id',
        email: 'test@example.com',
        role: UserRole.ADMIN,
      };

      const token = AuthService.generateToken(payload);
      const decoded = AuthService.verifyToken(token);
      
      expect(decoded).toBeDefined();
      expect(decoded?.userId).toBe(payload.userId);
      expect(decoded?.email).toBe(payload.email);
      expect(decoded?.role).toBe(payload.role);
    });

    it('should reject invalid token', () => {
      const invalidToken = 'invalid.token.here';
      const decoded = AuthService.verifyToken(invalidToken);
      
      expect(decoded).toBeNull();
    });
  });

  describe('getUserByEmail', () => {
    it('should return user when found', async () => {
      const mockUser = {
        id: 'test-user-id',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ADMIN,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
      };

      mockDb.queryOne.mockResolvedValue(mockUser);

      const user = await AuthService.getUserByEmail('test@example.com');
      
      expect(user).toEqual(mockUser);
      expect(mockDb.queryOne).toHaveBeenCalledWith(
        expect.stringContaining('SELECT u.id, u.email, u.name, ur.role'),
        ['test@example.com']
      );
    });

    it('should return null when user not found', async () => {
      mockDb.queryOne.mockResolvedValue(null);

      const user = await AuthService.getUserByEmail('nonexistent@example.com');
      
      expect(user).toBeNull();
    });
  });

  describe('getUserById', () => {
    it('should return user when found', async () => {
      const mockUser = {
        id: 'test-user-id',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ADMIN,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
      };

      mockDb.queryOne.mockResolvedValue(mockUser);

      const user = await AuthService.getUserById('test-user-id');
      
      expect(user).toEqual(mockUser);
      expect(mockDb.queryOne).toHaveBeenCalledWith(
        expect.stringContaining('SELECT u.id, u.email, u.name, ur.role'),
        ['test-user-id']
      );
    });
  });

  describe('createUser', () => {
    it('should create user with role', async () => {
      const mockUser = {
        id: 'new-user-id',
        email: 'newuser@example.com',
        name: 'New User',
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
      };

      const mockTransaction = jest.fn().mockImplementation(async (callback) => {
        const mockClient = {
          query: jest.fn()
            .mockResolvedValueOnce({ rows: [mockUser] }) // User insert
            .mockResolvedValueOnce({}), // Role insert
        };
        return callback(mockClient);
      });

      mockDb.transaction = mockTransaction;

      const result = await AuthService.createUser(
        'newuser@example.com',
        'New User',
        'password123',
        UserRole.ANALYST
      );

      expect(result).toEqual({ ...mockUser, role: UserRole.ANALYST });
      expect(mockTransaction).toHaveBeenCalled();
    });
  });

  describe('authenticate', () => {
    it('should authenticate valid user', async () => {
      const mockUser = {
        id: 'test-user-id',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ADMIN,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
      };

      const password = 'testpassword123';
      const hashedPassword = await AuthService.hashPassword(password);

      mockDb.queryOne
        .mockResolvedValueOnce(mockUser) // getUserByEmail
        .mockResolvedValueOnce({ password_hash: hashedPassword }); // password query

      const result = await AuthService.authenticate('test@example.com', password);
      
      expect(result).toBeDefined();
      expect(result?.user).toEqual(mockUser);
      expect(result?.token).toBeDefined();
      expect(typeof result?.token).toBe('string');
    });

    it('should reject invalid email', async () => {
      mockDb.queryOne.mockResolvedValue(null);

      const result = await AuthService.authenticate('invalid@example.com', 'password');
      
      expect(result).toBeNull();
    });

    it('should reject invalid password', async () => {
      const mockUser = {
        id: 'test-user-id',
        email: 'test@example.com',
        name: 'Test User',
        role: UserRole.ADMIN,
        created_at: '2023-01-01T00:00:00Z',
        updated_at: '2023-01-01T00:00:00Z',
      };

      const correctPassword = 'correctpassword';
      const hashedPassword = await AuthService.hashPassword(correctPassword);

      mockDb.queryOne
        .mockResolvedValueOnce(mockUser) // getUserByEmail
        .mockResolvedValueOnce({ password_hash: hashedPassword }); // password query

      const result = await AuthService.authenticate('test@example.com', 'wrongpassword');
      
      expect(result).toBeNull();
    });
  });
});