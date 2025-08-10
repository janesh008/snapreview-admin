import {
  validateRequest,
  validatePartialRequest,
  ValidationError,
  createUserSchema,
  updateUserSchema,
  createQRCodeSchema,
  updateQRCodeSchema,
  qrCodeFiltersSchema,
  customerFiltersSchema,
  loginSchema,
} from '../lib/validation';

describe('Validation Schemas', () => {
  describe('createUserSchema', () => {
    it('should validate valid user data', () => {
      const validData = {
        email: 'test@example.com',
        name: 'Test User',
        password: 'password123',
        role: 'admin' as const,
      };

      const result = validateRequest(createUserSchema, validData);
      expect(result).toEqual(validData);
    });

    it('should reject invalid email', () => {
      const invalidData = {
        email: 'invalid-email',
        name: 'Test User',
        password: 'password123',
      };

      expect(() => validateRequest(createUserSchema, invalidData)).toThrow(ValidationError);
    });

    it('should reject short password', () => {
      const invalidData = {
        email: 'test@example.com',
        name: 'Test User',
        password: '123',
      };

      expect(() => validateRequest(createUserSchema, invalidData)).toThrow(ValidationError);
    });

    it('should use default role when not provided', () => {
      const data = {
        email: 'test@example.com',
        name: 'Test User',
        password: 'password123',
      };

      const result = validateRequest(createUserSchema, data);
      expect(result.role).toBe('analyst');
    });
  });

  describe('updateUserSchema', () => {
    it('should validate partial user data', () => {
      const partialData = {
        name: 'Updated Name',
      };

      const result = validatePartialRequest(updateUserSchema, partialData);
      expect(result).toEqual(partialData);
    });

    it('should allow empty updates', () => {
      const result = validatePartialRequest(updateUserSchema, {});
      expect(result).toEqual({});
    });
  });

  describe('createQRCodeSchema', () => {
    it('should validate valid QR code data', () => {
      const validData = {
        business_id: '123e4567-e89b-12d3-a456-426614174000',
        target_url: 'https://example.com/review',
        quantity: 5,
      };

      const result = validateRequest(createQRCodeSchema, validData);
      expect(result).toEqual(validData);
    });

    it('should use default quantity when not provided', () => {
      const data = {
        business_id: '123e4567-e89b-12d3-a456-426614174000',
        target_url: 'https://example.com/review',
      };

      const result = validateRequest(createQRCodeSchema, data);
      expect(result.quantity).toBe(1);
    });

    it('should reject invalid UUID', () => {
      const invalidData = {
        business_id: 'invalid-uuid',
        target_url: 'https://example.com/review',
      };

      expect(() => validateRequest(createQRCodeSchema, invalidData)).toThrow(ValidationError);
    });

    it('should reject invalid URL', () => {
      const invalidData = {
        business_id: '123e4567-e89b-12d3-a456-426614174000',
        target_url: 'not-a-url',
      };

      expect(() => validateRequest(createQRCodeSchema, invalidData)).toThrow(ValidationError);
    });

    it('should reject quantity over limit', () => {
      const invalidData = {
        business_id: '123e4567-e89b-12d3-a456-426614174000',
        target_url: 'https://example.com/review',
        quantity: 1001,
      };

      expect(() => validateRequest(createQRCodeSchema, invalidData)).toThrow(ValidationError);
    });
  });

  describe('qrCodeFiltersSchema', () => {
    it('should validate valid filters', () => {
      const validFilters = {
        code: 'ABC123',
        business_name: 'Test Business',
        is_active: true,
        min_scans: 10,
        max_scans: 100,
        page: 2,
        limit: 50,
        sort_by: 'created_at',
        sort_order: 'ASC' as const,
      };

      const result = validateRequest(qrCodeFiltersSchema, validFilters);
      expect(result).toEqual(validFilters);
    });

    it('should use default pagination values', () => {
      const result = validateRequest(qrCodeFiltersSchema, {});
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.sort_order).toBe('DESC');
    });

    it('should reject invalid page number', () => {
      const invalidData = { page: 0 };
      expect(() => validateRequest(qrCodeFiltersSchema, invalidData)).toThrow(ValidationError);
    });

    it('should reject limit over maximum', () => {
      const invalidData = { limit: 101 };
      expect(() => validateRequest(qrCodeFiltersSchema, invalidData)).toThrow(ValidationError);
    });
  });

  describe('customerFiltersSchema', () => {
    it('should validate valid customer filters', () => {
      const validFilters = {
        name: 'Test Customer',
        business_type: 'Restaurant',
        location: 'New York',
        min_reviews: 5,
        max_reviews: 50,
        date_from: '2024-01-01T00:00:00Z',
        date_to: '2024-12-31T23:59:59Z',
      };

      const result = validateRequest(customerFiltersSchema, validFilters);
      expect(result.name).toBe('Test Customer');
      expect(result.business_type).toBe('Restaurant');
    });

    it('should reject invalid date format', () => {
      const invalidData = {
        date_from: 'invalid-date',
      };

      expect(() => validateRequest(customerFiltersSchema, invalidData)).toThrow(ValidationError);
    });
  });

  describe('loginSchema', () => {
    it('should validate valid login data', () => {
      const validData = {
        email: 'test@example.com',
        password: 'password123',
      };

      const result = validateRequest(loginSchema, validData);
      expect(result).toEqual(validData);
    });

    it('should reject empty password', () => {
      const invalidData = {
        email: 'test@example.com',
        password: '',
      };

      expect(() => validateRequest(loginSchema, invalidData)).toThrow(ValidationError);
    });
  });

  describe('ValidationError', () => {
    it('should create ValidationError with details', () => {
      try {
        validateRequest(createUserSchema, { email: 'invalid' });
      } catch (error) {
        expect(error).toBeInstanceOf(ValidationError);
        expect((error as ValidationError).validationErrors).toBeDefined();
        expect((error as ValidationError).validationErrors.length).toBeGreaterThan(0);
      }
    });

    it('should include field information in validation errors', () => {
      try {
        validateRequest(createUserSchema, { 
          email: 'invalid-email',
          name: '',
          password: '123'
        });
      } catch (error) {
        const validationError = error as ValidationError;
        const fields = validationError.validationErrors.map(e => e.field);
        expect(fields).toContain('email');
        expect(fields).toContain('name');
        expect(fields).toContain('password');
      }
    });
  });
});