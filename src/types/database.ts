// User and Role Types
export interface User {
  id: string;
  email: string;
  name: string;
  password_hash?: string;
  image?: string;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: 'super_admin' | 'admin' | 'analyst' | 'qr_manager';
  created_at: string;
  updated_at: string;
}

export interface UserWithRole extends User {
  role: UserRole['role'];
}

// QR Code Types
export interface QRCode {
  id: string;
  code: string;
  business_id: string;
  target_url: string;
  full_url: string;
  is_active: boolean;
  scan_count: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface QRCodeWithBusiness extends QRCode {
  business_name?: string;
  business_type?: string;
}

export interface QRCodeScan {
  id: string;
  qr_code_id: string;
  ip_address: string;
  user_agent: string;
  scanned_at: string;
  location_data?: any;
}

// Business Types (from existing schema)
export interface Business {
  id: string;
  name: string;
  type?: string;
  location?: string;
  email?: string;
  phone?: string;
  created_at: string;
  updated_at: string;
}

// Activity Log Types
export interface ActivityLog {
  id: string;
  user_id: string;
  action: string;
  resource_type: string;
  resource_id?: string;
  details?: any;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

// Dashboard Types
export interface DashboardStats {
  total_customers: number;
  total_qr_codes: number;
  active_qr_codes: number;
  total_positive_reviews: number;
  weekly_trends: TrendData[];
  monthly_trends: TrendData[];
}

export interface TrendData {
  date: string;
  qr_scans: number;
  reviews: number;
  new_customers: number;
}

export interface SystemMetric {
  id: string;
  metric_name: string;
  metric_value: number;
  metric_date: string;
  created_at: string;
}

// Customer Analytics Types
export interface CustomerAnalytics {
  customer_id: string;
  customer_name: string;
  business_type?: string;
  location?: string;
  total_qr_codes: number;
  total_scans: number;
  positive_reviews: number;
  negative_reviews: number;
  filtered_reviews: number;
  last_activity: string;
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedApiResponse<T = any> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// Filter Types
export interface CustomerFilters {
  name?: string;
  business_type?: string;
  location?: string;
  min_reviews?: number;
  max_reviews?: number;
  date_from?: string;
  date_to?: string;
}

export interface QRCodeFilters {
  code?: string;
  business_name?: string;
  is_active?: boolean;
  created_from?: string;
  created_to?: string;
  min_scans?: number;
  max_scans?: number;
}

export interface UserFilters {
  name?: string;
  email?: string;
  role?: UserRole['role'];
  created_from?: string;
  created_to?: string;
}

// Export Types
export interface ExportOptions {
  format: 'csv' | 'pdf';
  filters?: any;
  columns?: string[];
  filename?: string;
}

// Bulk Operation Types
export interface BulkQRCodeData {
  business_id: string;
  target_url: string;
  quantity?: number;
}

export interface BulkImportResult {
  success: number;
  failed: number;
  errors: string[];
  imported_codes: string[];
}