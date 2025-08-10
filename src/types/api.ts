import { NextApiRequest } from 'next';
import { UserWithRole } from './database';

// Extended API Request with user
export interface AuthenticatedApiRequest extends NextApiRequest {
  user: UserWithRole;
}

// Auth API Types
export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  data?: {
    user: UserWithRole;
    token: string;
  };
  error?: string;
}

export interface RegisterRequest {
  email: string;
  name: string;
  password: string;
  role?: 'super_admin' | 'admin' | 'analyst' | 'qr_manager';
}

// Dashboard API Types
export interface DashboardStatsResponse {
  success: boolean;
  data?: {
    total_customers: number;
    total_qr_codes: number;
    active_qr_codes: number;
    total_positive_reviews: number;
    weekly_trends: Array<{
      date: string;
      qr_scans: number;
      reviews: number;
      new_customers: number;
    }>;
    monthly_trends: Array<{
      date: string;
      qr_scans: number;
      reviews: number;
      new_customers: number;
    }>;
  };
  error?: string;
}

// QR Code API Types
export interface CreateQRCodeRequest {
  business_id: string;
  target_url: string;
  quantity?: number;
}

export interface UpdateQRCodeRequest {
  target_url?: string;
  is_active?: boolean;
}

export interface BulkGenerateQRRequest {
  business_id: string;
  quantity: number;
  target_url: string;
}

export interface QRCodeResponse {
  success: boolean;
  data?: {
    id: string;
    code: string;
    full_url: string;
    qr_image_png?: string;
    qr_image_svg?: string;
  };
  error?: string;
}

export interface BulkQRCodeResponse {
  success: boolean;
  data?: {
    generated_count: number;
    codes: Array<{
      id: string;
      code: string;
      full_url: string;
    }>;
  };
  error?: string;
}

// Customer API Types
export interface CustomerListRequest {
  page?: number;
  limit?: number;
  search?: string;
  business_type?: string;
  location?: string;
  min_reviews?: number;
  max_reviews?: number;
  sort_by?: string;
  sort_order?: 'ASC' | 'DESC';
}

export interface CustomerAnalyticsRequest {
  customer_id: string;
  date_from?: string;
  date_to?: string;
}

// User Management API Types
export interface CreateUserRequest {
  email: string;
  name: string;
  password: string;
  role: 'super_admin' | 'admin' | 'analyst' | 'qr_manager';
}

export interface UpdateUserRequest {
  name?: string;
  email?: string;
  role?: 'super_admin' | 'admin' | 'analyst' | 'qr_manager';
  password?: string;
}

export interface UserListRequest {
  page?: number;
  limit?: number;
  search?: string;
  role?: string;
  sort_by?: string;
  sort_order?: 'ASC' | 'DESC';
}

// Export API Types
export interface ExportRequest {
  type: 'customers' | 'qr_codes' | 'analytics';
  format: 'csv' | 'pdf';
  filters?: any;
  columns?: string[];
}

export interface ExportResponse {
  success: boolean;
  data?: {
    download_url: string;
    filename: string;
    expires_at: string;
  };
  error?: string;
}

// Bulk Import API Types
export interface BulkImportRequest {
  file: File;
  type: 'qr_codes' | 'customers';
  options?: {
    skip_duplicates?: boolean;
    update_existing?: boolean;
  };
}

export interface BulkImportResponse {
  success: boolean;
  data?: {
    processed: number;
    imported: number;
    updated: number;
    failed: number;
    errors: Array<{
      row: number;
      error: string;
    }>;
  };
  error?: string;
}

// Rate Limiting Types
export interface RateLimitInfo {
  limit: number;
  remaining: number;
  reset: number;
  retryAfter?: number;
}

// Error Response Types
export interface ApiError {
  success: false;
  error: string;
  message: string;
  code: number;
  details?: any;
  rate_limit?: RateLimitInfo;
}

// Validation Error Types
export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export interface ValidationErrorResponse extends ApiError {
  validation_errors: ValidationError[];
}