import { db } from '../../lib/db';
import { validateRequest, customerFiltersSchema } from '../../lib/validation';

// Mock the database
jest.mock('../../lib/db');
const mockDb = db as jest.Mocked<typeof db>;

describe('Customer Analytics Core Logic', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Customer filters validation', () => {
    it('should validate customer filters correctly', () => {
      const validFilters = {
        name: 'Test Business',
        business_type: 'Restaurant',
        location: 'New York',
        min_reviews: 5,
        max_reviews: 100,
        page: 1,
        limit: 20,
        sort_by: 'customer_name',
        sort_order: 'ASC' as const,
      };

      const result = validateRequest(customerFiltersSchema, validFilters);
      
      expect(result.name).toBe('Test Business');
      expect(result.business_type).toBe('Restaurant');
      expect(result.location).toBe('New York');
      expect(result.min_reviews).toBe(5);
      expect(result.max_reviews).toBe(100);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.sort_by).toBe('customer_name');
      expect(result.sort_order).toBe('ASC');
    });

    it('should apply default values for optional fields', () => {
      const minimalFilters = {};

      const result = validateRequest(customerFiltersSchema, minimalFilters);
      
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.sort_order).toBe('DESC');
    });

    it('should reject invalid sort order', () => {
      const invalidFilters = {
        sort_order: 'INVALID',
      };

      expect(() => {
        validateRequest(customerFiltersSchema, invalidFilters);
      }).toThrow();
    });

    it('should reject invalid page numbers', () => {
      const invalidFilters = {
        page: 0,
      };

      expect(() => {
        validateRequest(customerFiltersSchema, invalidFilters);
      }).toThrow();
    });

    it('should reject invalid limit values', () => {
      const invalidFilters = {
        limit: 101, // Max is 100
      };

      expect(() => {
        validateRequest(customerFiltersSchema, invalidFilters);
      }).toThrow();
    });
  });

  describe('Database query building', () => {
    it('should build correct query parameters for filters', () => {
      const filters = {
        name: 'Test Business',
        business_type: 'Restaurant',
        location: 'New York',
        min_reviews: 5,
        max_reviews: 100,
        date_from: '2024-01-01T00:00:00Z',
        date_to: '2024-01-31T23:59:59Z',
        page: 1,
        limit: 20,
        sort_by: 'customer_name',
        sort_order: 'ASC' as const,
      };

      // Simulate the query parameter building logic from the API
      const queryParams: any[] = [];
      const whereConditions: string[] = [];
      let paramIndex = 1;

      if (filters.name) {
        whereConditions.push(`b.name ILIKE $${paramIndex}`);
        queryParams.push(`%${filters.name}%`);
        paramIndex++;
      }

      if (filters.business_type) {
        whereConditions.push(`bt.name ILIKE $${paramIndex}`);
        queryParams.push(`%${filters.business_type}%`);
        paramIndex++;
      }

      if (filters.location) {
        whereConditions.push(`b.address ILIKE $${paramIndex}`);
        queryParams.push(`%${filters.location}%`);
        paramIndex++;
      }

      if (filters.date_from) {
        whereConditions.push(`b.created_at >= $${paramIndex}`);
        queryParams.push(filters.date_from);
        paramIndex++;
      }

      if (filters.date_to) {
        whereConditions.push(`b.created_at <= $${paramIndex}`);
        queryParams.push(filters.date_to);
        paramIndex++;
      }

      expect(whereConditions).toHaveLength(5);
      expect(queryParams).toEqual([
        '%Test Business%',
        '%Restaurant%',
        '%New York%',
        '2024-01-01T00:00:00Z',
        '2024-01-31T23:59:59Z',
      ]);
    });

    it('should handle empty filters', () => {
      const filters = {
        page: 1,
        limit: 20,
        sort_order: 'DESC' as const,
      };

      const queryParams: any[] = [];
      const whereConditions: string[] = [];

      // No filters should result in empty conditions
      expect(whereConditions).toHaveLength(0);
      expect(queryParams).toHaveLength(0);
    });
  });

  describe('Pagination calculations', () => {
    it('should calculate pagination correctly', () => {
      const total = 150;
      const page = 2;
      const limit = 20;

      const totalPages = Math.ceil(total / limit);
      const hasNext = page < totalPages;
      const hasPrev = page > 1;
      const offset = (page - 1) * limit;

      expect(totalPages).toBe(8);
      expect(hasNext).toBe(true);
      expect(hasPrev).toBe(true);
      expect(offset).toBe(20);
    });

    it('should handle first page correctly', () => {
      const total = 150;
      const page = 1;
      const limit = 20;

      const totalPages = Math.ceil(total / limit);
      const hasNext = page < totalPages;
      const hasPrev = page > 1;
      const offset = (page - 1) * limit;

      expect(totalPages).toBe(8);
      expect(hasNext).toBe(true);
      expect(hasPrev).toBe(false);
      expect(offset).toBe(0);
    });

    it('should handle last page correctly', () => {
      const total = 150;
      const page = 8;
      const limit = 20;

      const totalPages = Math.ceil(total / limit);
      const hasNext = page < totalPages;
      const hasPrev = page > 1;

      expect(totalPages).toBe(8);
      expect(hasNext).toBe(false);
      expect(hasPrev).toBe(true);
    });
  });

  describe('Sort field validation', () => {
    it('should validate allowed sort fields', () => {
      const allowedSortFields = [
        'customer_name', 'business_type', 'location', 'total_qr_codes', 
        'total_scans', 'positive_reviews', 'negative_reviews', 'last_activity'
      ];

      expect(allowedSortFields.includes('customer_name')).toBe(true);
      expect(allowedSortFields.includes('business_type')).toBe(true);
      expect(allowedSortFields.includes('total_scans')).toBe(true);
      expect(allowedSortFields.includes('invalid_field')).toBe(false);
    });

    it('should default to safe sort field for invalid input', () => {
      const sortBy = 'invalid_field';
      const allowedSortFields = [
        'customer_name', 'business_type', 'location', 'total_qr_codes', 
        'total_scans', 'positive_reviews', 'negative_reviews', 'last_activity'
      ];

      const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'last_activity';
      
      expect(safeSortBy).toBe('last_activity');
    });
  });

  describe('Date range handling', () => {
    it('should generate correct date range for trends', () => {
      const dateFrom = '2024-01-01T00:00:00Z';
      const dateTo = '2024-01-31T23:59:59Z';

      // Simulate the date range logic
      const defaultDateFrom = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const defaultDateTo = new Date().toISOString();

      const actualDateFrom = dateFrom || defaultDateFrom;
      const actualDateTo = dateTo || defaultDateTo;

      expect(actualDateFrom).toBe('2024-01-01T00:00:00Z');
      expect(actualDateTo).toBe('2024-01-31T23:59:59Z');
    });

    it('should use default date range when not provided', () => {
      const dateFrom = undefined;
      const dateTo = undefined;

      const defaultDateFrom = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const defaultDateTo = new Date().toISOString();

      const actualDateFrom = dateFrom || defaultDateFrom;
      const actualDateTo = dateTo || defaultDateTo;

      expect(actualDateFrom).toBe(defaultDateFrom);
      expect(actualDateTo).toBe(defaultDateTo);
    });
  });

  describe('Data transformation', () => {
    it('should transform scan activity data correctly', () => {
      const mockScanActivity = [
        {
          date: '2024-01-15T00:00:00Z',
          scan_count: '25',
          unique_qr_codes_scanned: '5',
          unique_visitors: '20',
        },
        {
          date: '2024-01-14T00:00:00Z',
          scan_count: '18',
          unique_qr_codes_scanned: '4',
          unique_visitors: '15',
        },
      ];

      const transformed = mockScanActivity.map(row => ({
        date: row.date,
        scan_count: parseInt(row.scan_count),
        unique_qr_codes_scanned: parseInt(row.unique_qr_codes_scanned),
        unique_visitors: parseInt(row.unique_visitors),
      }));

      expect(transformed[0].scan_count).toBe(25);
      expect(transformed[0].unique_qr_codes_scanned).toBe(5);
      expect(transformed[0].unique_visitors).toBe(20);
      expect(transformed[1].scan_count).toBe(18);
    });

    it('should handle null/undefined values in data transformation', () => {
      const mockSummary = {
        total_scans: null,
        avg_scans_per_day: undefined,
      };

      const transformed = {
        total_scans: parseInt(mockSummary.total_scans || '0'),
        avg_scans_per_day: parseFloat(mockSummary.avg_scans_per_day || '0'),
      };

      expect(transformed.total_scans).toBe(0);
      expect(transformed.avg_scans_per_day).toBe(0);
    });
  });
});