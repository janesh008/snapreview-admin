import { DatabaseUtils } from '../lib/database-utils';

// Mock the database
jest.mock('../lib/db', () => ({
  db: {
    query: jest.fn(),
    queryOne: jest.fn(),
  },
}));

import { db } from '../lib/db';

describe('DatabaseUtils', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('buildPaginationQuery', () => {
    it('should build basic pagination query', () => {
      const baseQuery = 'SELECT * FROM users';
      const options = { page: 2, limit: 10 };
      
      const result = DatabaseUtils.buildPaginationQuery(baseQuery, options);
      
      expect(result.query).toBe('SELECT * FROM users LIMIT 10 OFFSET 10');
      expect(result.offset).toBe(10);
    });

    it('should add sorting when specified', () => {
      const baseQuery = 'SELECT * FROM users';
      const options = { page: 1, limit: 10, sortBy: 'name', sortOrder: 'ASC' as const };
      
      const result = DatabaseUtils.buildPaginationQuery(baseQuery, options);
      
      expect(result.query).toBe('SELECT * FROM users ORDER BY name ASC LIMIT 10 OFFSET 0');
    });

    it('should use default sort order when not specified', () => {
      const baseQuery = 'SELECT * FROM users';
      const options = { page: 1, limit: 10, sortBy: 'created_at' };
      
      const result = DatabaseUtils.buildPaginationQuery(baseQuery, options);
      
      expect(result.query).toBe('SELECT * FROM users ORDER BY created_at DESC LIMIT 10 OFFSET 0');
    });

    it('should generate count query', () => {
      const baseQuery = 'SELECT u.*, r.role FROM users u LEFT JOIN roles r ON u.id = r.user_id';
      const options = { page: 1, limit: 10 };
      
      const result = DatabaseUtils.buildPaginationQuery(baseQuery, options);
      
      expect(result.countQuery).toBe('SELECT COUNT(*) as total FROM users u LEFT JOIN roles r ON u.id = r.user_id');
    });

    it('should use custom count query when provided', () => {
      const baseQuery = 'SELECT * FROM users';
      const customCountQuery = 'SELECT COUNT(DISTINCT id) as total FROM users';
      const options = { page: 1, limit: 10 };
      
      const result = DatabaseUtils.buildPaginationQuery(baseQuery, options, customCountQuery);
      
      expect(result.countQuery).toBe(customCountQuery);
    });
  });

  describe('executePaginatedQuery', () => {
    it('should execute paginated query and return results', async () => {
      const mockData = [
        { id: 1, name: 'User 1' },
        { id: 2, name: 'User 2' },
      ];
      const mockCount = { total: '25' };

      (db.query as jest.Mock).mockResolvedValue(mockData);
      (db.queryOne as jest.Mock).mockResolvedValue(mockCount);

      const baseQuery = 'SELECT * FROM users';
      const params = [];
      const options = { page: 2, limit: 10 };

      const result = await DatabaseUtils.executePaginatedQuery(baseQuery, params, options);

      expect(result.data).toEqual(mockData);
      expect(result.pagination).toEqual({
        page: 2,
        limit: 10,
        total: 25,
        totalPages: 3,
        hasNext: true,
        hasPrev: true,
      });
    });

    it('should handle zero results', async () => {
      (db.query as jest.Mock).mockResolvedValue([]);
      (db.queryOne as jest.Mock).mockResolvedValue({ total: '0' });

      const result = await DatabaseUtils.executePaginatedQuery('SELECT * FROM users', [], { page: 1, limit: 10 });

      expect(result.data).toEqual([]);
      expect(result.pagination.total).toBe(0);
      expect(result.pagination.totalPages).toBe(0);
      expect(result.pagination.hasNext).toBe(false);
      expect(result.pagination.hasPrev).toBe(false);
    });
  });

  describe('buildSearchConditions', () => {
    it('should build search conditions for multiple fields', () => {
      const searchFields = ['name', 'email'];
      const searchTerm = 'john';
      
      const result = DatabaseUtils.buildSearchConditions(searchFields, searchTerm);
      
      expect(result.condition).toBe('(name ILIKE $1 OR email ILIKE $1)');
      expect(result.params).toEqual(['%john%']);
    });

    it('should return empty condition for empty search term', () => {
      const result = DatabaseUtils.buildSearchConditions(['name'], '');
      
      expect(result.condition).toBe('');
      expect(result.params).toEqual([]);
    });

    it('should return empty condition for empty fields', () => {
      const result = DatabaseUtils.buildSearchConditions([], 'search');
      
      expect(result.condition).toBe('');
      expect(result.params).toEqual([]);
    });

    it('should use custom parameter index', () => {
      const result = DatabaseUtils.buildSearchConditions(['name'], 'john', 3);
      
      expect(result.condition).toBe('(name ILIKE $3)');
    });
  });

  describe('buildFilterConditions', () => {
    it('should build simple equality filters', () => {
      const filters = {
        status: 'active',
        type: 'user',
      };
      
      const result = DatabaseUtils.buildFilterConditions(filters);
      
      expect(result.conditions).toContain('status = $1');
      expect(result.conditions).toContain('type = $2');
      expect(result.params).toEqual(['active', 'user']);
    });

    it('should handle array filters (IN clause)', () => {
      const filters = {
        status: ['active', 'pending'],
      };
      
      const result = DatabaseUtils.buildFilterConditions(filters);
      
      expect(result.conditions[0]).toBe('status IN ($1, $2)');
      expect(result.params).toEqual(['active', 'pending']);
    });

    it('should handle complex filters with operators', () => {
      const filters = {
        age: { operator: '>=', value: 18 },
        score: { operator: '<', value: 100 },
      };
      
      const result = DatabaseUtils.buildFilterConditions(filters);
      
      expect(result.conditions).toContain('age >= $1');
      expect(result.conditions).toContain('score < $2');
      expect(result.params).toEqual([18, 100]);
    });

    it('should skip null, undefined, and empty values', () => {
      const filters = {
        name: 'John',
        email: null,
        status: undefined,
        type: '',
      };
      
      const result = DatabaseUtils.buildFilterConditions(filters);
      
      expect(result.conditions).toHaveLength(1);
      expect(result.conditions[0]).toBe('name = $1');
      expect(result.params).toEqual(['John']);
    });

    it('should use custom starting parameter index', () => {
      const filters = { name: 'John' };
      
      const result = DatabaseUtils.buildFilterConditions(filters, 5);
      
      expect(result.conditions[0]).toBe('name = $5');
    });
  });

  describe('generateUniqueCode', () => {
    it('should generate code of specified length', () => {
      const code = DatabaseUtils.generateUniqueCode(10);
      expect(code).toHaveLength(10);
    });

    it('should generate code with valid characters', () => {
      const code = DatabaseUtils.generateUniqueCode(8);
      expect(code).toMatch(/^[A-Z0-9]+$/);
    });

    it('should use default length when not specified', () => {
      const code = DatabaseUtils.generateUniqueCode();
      expect(code).toHaveLength(8);
    });
  });

  describe('isCodeUnique', () => {
    it('should return true when code is unique', async () => {
      (db.queryOne as jest.Mock).mockResolvedValue(null);
      
      const isUnique = await DatabaseUtils.isCodeUnique('users', 'code', 'ABC123');
      
      expect(isUnique).toBe(true);
      expect(db.queryOne).toHaveBeenCalledWith(
        'SELECT 1 FROM users WHERE code = $1 LIMIT 1',
        ['ABC123']
      );
    });

    it('should return false when code exists', async () => {
      (db.queryOne as jest.Mock).mockResolvedValue({ exists: true });
      
      const isUnique = await DatabaseUtils.isCodeUnique('users', 'code', 'ABC123');
      
      expect(isUnique).toBe(false);
    });
  });

  describe('generateUniqueCodeForTable', () => {
    it('should generate unique code for table', async () => {
      (db.queryOne as jest.Mock).mockResolvedValue(null); // Code is unique
      
      const code = await DatabaseUtils.generateUniqueCodeForTable('qr_codes', 'code');
      
      expect(code).toHaveLength(8);
      expect(code).toMatch(/^[A-Z0-9]+$/);
    });

    it('should retry when code is not unique', async () => {
      (db.queryOne as jest.Mock)
        .mockResolvedValueOnce({ exists: true }) // First attempt: not unique
        .mockResolvedValueOnce(null); // Second attempt: unique
      
      const code = await DatabaseUtils.generateUniqueCodeForTable('qr_codes', 'code');
      
      expect(code).toHaveLength(8);
      expect(db.queryOne).toHaveBeenCalledTimes(2);
    });

    it('should throw error after max attempts', async () => {
      (db.queryOne as jest.Mock).mockResolvedValue({ exists: true }); // Always not unique
      
      await expect(
        DatabaseUtils.generateUniqueCodeForTable('qr_codes', 'code', 8, 3)
      ).rejects.toThrow('Failed to generate unique code after 3 attempts');
    });
  });

  describe('bulkInsert', () => {
    it('should perform bulk insert', async () => {
      (db.query as jest.Mock).mockResolvedValue([]);
      
      const table = 'users';
      const columns = ['name', 'email'];
      const data = [
        ['John', 'john@example.com'],
        ['Jane', 'jane@example.com'],
      ];
      
      await DatabaseUtils.bulkInsert(table, columns, data);
      
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO users (name, email)'),
        ['John', 'john@example.com', 'Jane', 'jane@example.com']
      );
    });

    it('should handle empty data', async () => {
      await DatabaseUtils.bulkInsert('users', ['name'], []);
      
      expect(db.query).not.toHaveBeenCalled();
    });

    it('should include conflict clause when provided', async () => {
      (db.query as jest.Mock).mockResolvedValue([]);
      
      await DatabaseUtils.bulkInsert(
        'users',
        ['email'],
        [['test@example.com']],
        'DO NOTHING'
      );
      
      expect(db.query).toHaveBeenCalledWith(
        expect.stringContaining('ON CONFLICT DO NOTHING'),
        ['test@example.com']
      );
    });
  });

  describe('executeWithRetry', () => {
    it('should execute function successfully on first attempt', async () => {
      const mockFn = jest.fn().mockResolvedValue('success');
      
      const result = await DatabaseUtils.executeWithRetry(mockFn);
      
      expect(result).toBe('success');
      expect(mockFn).toHaveBeenCalledTimes(1);
    });
  });

  describe('healthCheck', () => {
    it('should return healthy status when database is accessible', async () => {
      (db.query as jest.Mock).mockResolvedValue([]);
      
      const result = await DatabaseUtils.healthCheck();
      
      expect(result.status).toBe('healthy');
      expect(result.latency).toBeGreaterThanOrEqual(0);
      expect(result.error).toBeUndefined();
    });

    it('should return unhealthy status when database is not accessible', async () => {
      const error = new Error('Connection failed');
      (db.query as jest.Mock).mockRejectedValue(error);
      
      const result = await DatabaseUtils.healthCheck();
      
      expect(result.status).toBe('unhealthy');
      expect(result.latency).toBeGreaterThanOrEqual(0);
      expect(result.error).toBe('Connection failed');
    });
  });
});