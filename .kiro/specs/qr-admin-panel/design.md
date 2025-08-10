# Design Document

## Overview

The QR-based AI Review Platform Admin Panel is a Next.js application with PostgreSQL backend that provides comprehensive management capabilities for QR codes, customer analytics, and user administration. The system leverages your existing database schema while adding new tables for QR code management, user roles, and audit logging. The architecture follows enterprise-grade patterns with role-based access control, API rate limiting, and real-time analytics.

## Architecture

### Technology Stack
- **Frontend**: Next.js 14 with React, TailwindCSS for styling
- **Backend**: Next.js API routes with middleware
- **Database**: PostgreSQL with existing schema integration
- **Charts**: Recharts for interactive data visualization
- **Validation**: Zod for API request validation
- **Rate Limiting**: Custom middleware with Redis/memory store
- **File Generation**: QR code generation with qrcode library, PDF export with jsPDF

### System Architecture

```mermaid
graph TB
    A[Next.js Frontend] --> B[API Routes]
    B --> C[Authentication Middleware]
    B --> D[RBAC Middleware]
    B --> E[Rate Limiting Middleware]
    B --> F[Validation Middleware]
    F --> G[Business Logic Layer]
    G --> H[Database Layer]
    H --> I[PostgreSQL Database]
    
    J[Supabase Auth] --> C
    K[Redis/Memory Store] --> E
    
    subgraph "Database Tables"
        I --> L[Existing Tables]
        I --> M[New QR Tables]
        I --> N[User Roles Tables]
        I --> O[Audit Log Tables]
    end
```

## Components and Interfaces

### Frontend Components Structure

```
src/
├── components/
│   ├── ui/                     # Reusable UI components
│   │   ├── Button.tsx
│   │   ├── Input.tsx
│   │   ├── Modal.tsx
│   │   ├── Table.tsx
│   │   └── Chart.tsx
│   ├── layout/
│   │   ├── Sidebar.tsx
│   │   ├── Header.tsx
│   │   └── Layout.tsx
│   ├── dashboard/
│   │   ├── StatsCards.tsx
│   │   ├── TrendsChart.tsx
│   │   └── RealtimeMetrics.tsx
│   ├── customers/
│   │   ├── CustomerTable.tsx
│   │   ├── CustomerFilters.tsx
│   │   └── CustomerAnalytics.tsx
│   ├── users/
│   │   ├── UserManagement.tsx
│   │   ├── RoleAssignment.tsx
│   │   └── ActivityLog.tsx
│   ├── qr/
│   │   ├── QRManagement.tsx
│   │   ├── QRGenerator.tsx
│   │   ├── BulkImport.tsx
│   │   └── QRCodeDisplay.tsx
│   └── common/
│       ├── ThemeToggle.tsx
│       ├── LoadingSpinner.tsx
│       └── ErrorBoundary.tsx
├── pages/
│   ├── api/                    # API routes
│   ├── dashboard/
│   ├── customers/
│   ├── users/
│   ├── qr/
│   └── _app.tsx
├── lib/
│   ├── auth.ts
│   ├── db.ts
│   ├── validation.ts
│   └── utils.ts
└── types/
    ├── database.ts
    ├── api.ts
    └── components.ts
```

### API Route Structure

```
/api/
├── auth/
│   ├── login.ts
│   ├── logout.ts
│   └── session.ts
├── dashboard/
│   └── stats.ts
├── customers/
│   ├── index.ts              # GET all, POST create
│   ├── [id].ts               # GET, PUT, DELETE specific
│   └── analytics.ts
├── users/
│   ├── index.ts
│   ├── [id].ts
│   ├── roles.ts
│   └── activity.ts
├── qr/
│   ├── index.ts              # QR management CRUD
│   ├── generate.ts           # Bulk generation
│   ├── mappings.ts
│   └── bulk-import.ts
└── export/
    ├── csv.ts
    └── pdf.ts
```

## Data Models

### New Database Tables Required

The system will integrate with your existing schema and add the following new tables:

#### User Roles and Permissions
```sql
-- User roles table
user_roles (
  id: uuid PRIMARY KEY,
  user_id: uuid REFERENCES users(id),
  role: varchar(50) NOT NULL, -- 'super_admin', 'admin', 'analyst', 'qr_manager'
  created_at: timestamp with time zone,
  updated_at: timestamp with time zone
)

-- Role permissions table
role_permissions (
  id: uuid PRIMARY KEY,
  role: varchar(50) NOT NULL,
  resource: varchar(100) NOT NULL, -- 'qr_codes', 'users', 'analytics', etc.
  action: varchar(50) NOT NULL, -- 'create', 'read', 'update', 'delete'
  created_at: timestamp with time zone
)
```

#### QR Code Management
```sql
-- QR codes table
qr_codes (
  id: uuid PRIMARY KEY,
  code: varchar(8) UNIQUE NOT NULL, -- 8-character unique code
  business_id: uuid REFERENCES businesses(id),
  target_url: text NOT NULL,
  full_url: varchar(255) NOT NULL, -- review.snapreview.ai/{code}
  is_active: boolean DEFAULT true,
  scan_count: integer DEFAULT 0,
  created_by: uuid REFERENCES users(id),
  created_at: timestamp with time zone,
  updated_at: timestamp with time zone
)

-- QR code scans tracking
qr_code_scans (
  id: uuid PRIMARY KEY,
  qr_code_id: uuid REFERENCES qr_codes(id),
  ip_address: inet,
  user_agent: text,
  scanned_at: timestamp with time zone,
  location_data: jsonb -- Optional geolocation data
)
```

#### Audit and Activity Logging
```sql
-- Activity logs table
activity_logs (
  id: uuid PRIMARY KEY,
  user_id: uuid REFERENCES users(id),
  action: varchar(100) NOT NULL,
  resource_type: varchar(50) NOT NULL,
  resource_id: uuid,
  details: jsonb,
  ip_address: inet,
  user_agent: text,
  created_at: timestamp with time zone
)

-- System metrics for dashboard
system_metrics (
  id: uuid PRIMARY KEY,
  metric_name: varchar(100) NOT NULL,
  metric_value: numeric NOT NULL,
  metric_date: date NOT NULL,
  created_at: timestamp with time zone,
  UNIQUE(metric_name, metric_date)
)
```

### TypeScript Interfaces

```typescript
// User and Role Types
interface UserRole {
  id: string;
  user_id: string;
  role: 'super_admin' | 'admin' | 'analyst' | 'qr_manager';
  created_at: string;
  updated_at: string;
}

interface User extends UserRole {
  name: string;
  email: string;
  image?: string;
  created_at: string;
  updated_at: string;
}

// QR Code Types
interface QRCode {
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
  business?: Business;
}

interface QRCodeScan {
  id: string;
  qr_code_id: string;
  ip_address: string;
  user_agent: string;
  scanned_at: string;
  location_data?: any;
}

// Dashboard Types
interface DashboardStats {
  total_customers: number;
  total_qr_codes: number;
  active_qr_codes: number;
  total_positive_reviews: number;
  weekly_trends: TrendData[];
  monthly_trends: TrendData[];
}

interface TrendData {
  date: string;
  qr_scans: number;
  reviews: number;
  new_customers: number;
}

// API Response Types
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
```

## Error Handling

### API Error Handling Strategy

```typescript
// Standardized error response format
interface ApiError {
  success: false;
  error: string;
  message: string;
  code: number;
  details?: any;
}

// Error types
enum ErrorCodes {
  VALIDATION_ERROR = 400,
  UNAUTHORIZED = 401,
  FORBIDDEN = 403,
  NOT_FOUND = 404,
  RATE_LIMIT_EXCEEDED = 429,
  INTERNAL_SERVER_ERROR = 500
}

// Error handling middleware
const errorHandler = (error: any, req: NextApiRequest, res: NextApiResponse) => {
  if (error.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      error: 'Validation Error',
      message: error.message,
      code: 400,
      details: error.details
    });
  }
  
  // Handle other error types...
};
```

### Frontend Error Handling

```typescript
// Error boundary component for React
class ErrorBoundary extends React.Component {
  // Handle component errors
}

// API error handling hook
const useApiError = () => {
  const [error, setError] = useState<string | null>(null);
  
  const handleError = (error: any) => {
    if (error.response?.data?.message) {
      setError(error.response.data.message);
    } else {
      setError('An unexpected error occurred');
    }
  };
  
  return { error, handleError, clearError: () => setError(null) };
};
```

## Testing Strategy

### Unit Testing
- **Components**: Test all React components with Jest and React Testing Library
- **API Routes**: Test all API endpoints with supertest
- **Utilities**: Test helper functions and validation schemas
- **Database**: Test database queries and migrations

### Integration Testing
- **Authentication Flow**: Test complete auth flow with Supabase
- **RBAC**: Test role-based access control across different user types
- **QR Generation**: Test QR code generation and uniqueness validation
- **Data Export**: Test CSV/PDF export functionality

### End-to-End Testing
- **User Workflows**: Test complete user journeys with Playwright
- **Dashboard Analytics**: Test real-time data updates
- **Bulk Operations**: Test bulk QR generation and import
- **Theme Switching**: Test UI theme toggle functionality

### Performance Testing
- **API Response Times**: Ensure all endpoints respond within 500ms
- **Database Queries**: Optimize queries with proper indexing
- **Large Dataset Handling**: Test with 10,000+ QR codes
- **Concurrent Users**: Test with multiple simultaneous users

### Security Testing
- **Authentication**: Test auth bypass attempts
- **Authorization**: Test role escalation attempts
- **Input Validation**: Test SQL injection and XSS prevention
- **Rate Limiting**: Test API rate limit enforcement

## Security Considerations

### Authentication & Authorization
- Supabase Auth integration with JWT tokens
- Role-based middleware for all protected routes
- Session management with secure cookies
- Password hashing with bcrypt

### API Security
- Input validation with Zod schemas
- SQL injection prevention with parameterized queries
- XSS prevention with input sanitization
- CSRF protection with tokens

### Data Protection
- Sensitive data encryption at rest
- Secure transmission with HTTPS
- PII data handling compliance
- Audit logging for all sensitive operations

### Rate Limiting
- API endpoint rate limiting (100 requests/minute per user)
- Bulk operation limits (max 1000 QR codes per batch)
- Export operation limits (max 5 exports per hour)
- Failed login attempt protection

## Performance Optimization

### Database Optimization
- Indexes on frequently queried columns (qr_codes.code, business_id)
- Connection pooling for database connections
- Query optimization with EXPLAIN ANALYZE
- Pagination for large datasets

### Frontend Optimization
- Code splitting with Next.js dynamic imports
- Image optimization with Next.js Image component
- Caching with SWR for API responses
- Lazy loading for charts and heavy components

### API Optimization
- Response caching for dashboard statistics
- Compression middleware for API responses
- Efficient pagination with cursor-based approach
- Background jobs for bulk operations

This design provides a comprehensive foundation for building the production-grade Admin Panel while integrating seamlessly with your existing database schema and business requirements.