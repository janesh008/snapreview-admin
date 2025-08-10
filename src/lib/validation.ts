import { z } from 'zod';

// Base validation schemas
export const uuidSchema = z.string().uuid();
export const emailSchema = z.string().email();
export const passwordSchema = z.string().min(8).max(128);
export const nameSchema = z.string().min(1).max(255);
export const urlSchema = z.string().url();
export const dateSchema = z.string().datetime();

// User validation schemas
export const userRoleSchema = z.enum(['super_admin', 'admin', 'analyst', 'qr_manager']);

export const createUserSchema = z.object({
  email: emailSchema,
  name: nameSchema,
  password: passwordSchema,
  role: userRoleSchema.optional().default('analyst'),
});

export const updateUserSchema = z.object({
  email: emailSchema.optional(),
  name: nameSchema.optional(),
  password: passwordSchema.optional(),
  role: userRoleSchema.optional(),
});

export const userFiltersSchema = z.object({
  name: z.string().optional(),
  email: z.string().optional(),
  role: userRoleSchema.optional(),
  created_from: dateSchema.optional(),
  created_to: dateSchema.optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  sort_by: z.string().optional(),
  sort_order: z.enum(['ASC', 'DESC']).default('DESC'),
});

// Authentication validation schemas
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

export const registerSchema = createUserSchema;

// QR Code validation schemas
export const qrCodeSchema = z.string().length(8).regex(/^[A-Z0-9]+$/);

export const createQRCodeSchema = z.object({
  business_id: uuidSchema,
  target_url: urlSchema,
  quantity: z.number().int().min(1).max(1000).optional().default(1),
});

export const updateQRCodeSchema = z.object({
  target_url: urlSchema.optional(),
  is_active: z.boolean().optional(),
});

export const bulkGenerateQRSchema = z.object({
  business_id: uuidSchema,
  quantity: z.number().int().min(1).max(1000),
  target_url: urlSchema,
});

export const qrCodeFiltersSchema = z.object({
  code: z.string().optional(),
  business_name: z.string().optional(),
  is_active: z.boolean().optional(),
  created_from: dateSchema.optional(),
  created_to: dateSchema.optional(),
  min_scans: z.number().int().min(0).optional(),
  max_scans: z.number().int().min(0).optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  sort_by: z.string().optional(),
  sort_order: z.enum(['ASC', 'DESC']).default('DESC'),
});

// Business validation schemas
export const createBusinessSchema = z.object({
  name: nameSchema,
  type: z.string().optional(),
  location: z.string().optional(),
  email: emailSchema.optional(),
  phone: z.string().optional(),
});

export const updateBusinessSchema = z.object({
  name: nameSchema.optional(),
  type: z.string().optional(),
  location: z.string().optional(),
  email: emailSchema.optional(),
  phone: z.string().optional(),
});

// Customer analytics validation schemas
export const customerFiltersSchema = z.object({
  name: z.string().optional(),
  business_type: z.string().optional(),
  location: z.string().optional(),
  min_reviews: z.number().int().min(0).optional(),
  max_reviews: z.number().int().min(0).optional(),
  date_from: dateSchema.optional(),
  date_to: dateSchema.optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  sort_by: z.string().optional(),
  sort_order: z.enum(['ASC', 'DESC']).default('DESC'),
});

export const customerAnalyticsRequestSchema = z.object({
  customer_id: uuidSchema,
  date_from: dateSchema.optional(),
  date_to: dateSchema.optional(),
});

// Dashboard validation schemas
export const dashboardStatsRequestSchema = z.object({
  date_from: dateSchema.optional(),
  date_to: dateSchema.optional(),
  include_trends: z.boolean().default(true),
});

// Export validation schemas
export const exportRequestSchema = z.object({
  type: z.enum(['customers', 'qr_codes', 'analytics']),
  format: z.enum(['csv', 'pdf']),
  filters: z.record(z.any()).optional(),
  columns: z.array(z.string()).optional(),
  filename: z.string().optional(),
});

// Bulk import validation schemas
export const bulkImportOptionsSchema = z.object({
  skip_duplicates: z.boolean().default(true),
  update_existing: z.boolean().default(false),
});

// Activity log validation schemas
export const activityLogSchema = z.object({
  action: z.string().min(1).max(100),
  resource_type: z.string().min(1).max(50),
  resource_id: uuidSchema.optional(),
  details: z.record(z.any()).optional(),
});

// Pagination validation schema
export const paginationSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  sort_by: z.string().optional(),
  sort_order: z.enum(['ASC', 'DESC']).default('DESC'),
});

// API response validation schemas
export const apiResponseSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  error: z.string().optional(),
  message: z.string().optional(),
});

export const paginatedApiResponseSchema = apiResponseSchema.extend({
  pagination: z.object({
    page: z.number().int(),
    limit: z.number().int(),
    total: z.number().int(),
    totalPages: z.number().int(),
    hasNext: z.boolean(),
    hasPrev: z.boolean(),
  }).optional(),
});

// Validation helper functions
export function validateRequest<T>(schema: z.ZodSchema<T>, data: unknown): T {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const validationErrors = error.errors.map(err => ({
        field: err.path.join('.'),
        message: err.message,
        code: err.code,
      }));
      
      throw new ValidationError('Validation failed', validationErrors);
    }
    throw error;
  }
}

export function validatePartialRequest<T>(schema: z.ZodObject<any>, data: unknown): Partial<T> {
  try {
    return schema.partial().parse(data) as Partial<T>;
  } catch (error) {
    if (error instanceof z.ZodError) {
      const validationErrors = error.errors.map(err => ({
        field: err.path.join('.'),
        message: err.message,
        code: err.code,
      }));
      
      throw new ValidationError('Validation failed', validationErrors);
    }
    throw error;
  }
}

// Custom validation error class
export class ValidationError extends Error {
  public validationErrors: Array<{
    field: string;
    message: string;
    code: string;
  }>;

  constructor(message: string, validationErrors: Array<{ field: string; message: string; code: string }>) {
    super(message);
    this.name = 'ValidationError';
    this.validationErrors = validationErrors;
  }
}

// Type exports for use in API routes
export type CreateUserRequest = z.infer<typeof createUserSchema>;
export type UpdateUserRequest = z.infer<typeof updateUserSchema>;
export type UserFiltersRequest = z.infer<typeof userFiltersSchema>;
export type LoginRequest = z.infer<typeof loginSchema>;
export type RegisterRequest = z.infer<typeof registerSchema>;
export type CreateQRCodeRequest = z.infer<typeof createQRCodeSchema>;
export type UpdateQRCodeRequest = z.infer<typeof updateQRCodeSchema>;
export type BulkGenerateQRRequest = z.infer<typeof bulkGenerateQRSchema>;
export type QRCodeFiltersRequest = z.infer<typeof qrCodeFiltersSchema>;
export type CustomerFiltersRequest = z.infer<typeof customerFiltersSchema>;
export type CustomerAnalyticsRequest = z.infer<typeof customerAnalyticsRequestSchema>;
export type DashboardStatsRequest = z.infer<typeof dashboardStatsRequestSchema>;
export type ExportRequest = z.infer<typeof exportRequestSchema>;
export type BulkImportOptions = z.infer<typeof bulkImportOptionsSchema>;
export type ActivityLogRequest = z.infer<typeof activityLogSchema>;
export type PaginationRequest = z.infer<typeof paginationSchema>;