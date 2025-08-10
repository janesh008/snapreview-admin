# QR Admin Panel

Production-grade Admin Panel for QR-based AI Review Platform built with Next.js, TypeScript, and PostgreSQL.

## Features

- **Dashboard Analytics**: Real-time metrics and trends visualization
- **QR Code Management**: Generate, manage, and track QR codes
- **Customer Analytics**: Comprehensive customer data analysis
- **User Management**: Role-based access control (RBAC)
- **Data Export**: CSV and PDF export capabilities
- **Responsive Design**: Works on desktop, tablet, and mobile

## Tech Stack

- **Frontend**: Next.js 14, React, TypeScript, TailwindCSS
- **Backend**: Next.js API routes, PostgreSQL
- **Authentication**: Supabase Auth + Custom JWT
- **Charts**: Recharts
- **Validation**: Zod
- **Database**: PostgreSQL with connection pooling

## Getting Started

### Prerequisites

- Node.js 18+ 
- PostgreSQL database
- Supabase account (for authentication)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd qr-admin-panel
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
```

Update the `.env` file with your database and Supabase credentials:

```env
# PostgreSQL connection details
POSTGRES_HOST=your_postgres_host
POSTGRES_USER=your_postgres_user
POSTGRES_PASSWORD=your_postgres_password
POSTGRES_DATABASE=your_postgres_database
POSTGRES_PORT=5432

# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# NextAuth.js Configuration
NEXTAUTH_SECRET=your_nextauth_secret
NEXTAUTH_URL=http://localhost:3000
```

4. Initialize the database:
```bash
npm run db:init
```

5. Start the development server:
```bash
npm run dev
```

6. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Project Structure

```
src/
├── app/                    # Next.js app directory
├── components/             # React components
│   ├── ui/                # Reusable UI components
│   ├── layout/            # Layout components
│   ├── dashboard/         # Dashboard components
│   ├── customers/         # Customer components
│   ├── users/             # User management components
│   └── qr/                # QR code components
├── lib/                   # Utility libraries
│   ├── auth.ts           # Authentication utilities
│   ├── db.ts             # Database connection
│   ├── database-utils.ts # Database helper functions
│   └── supabase.ts       # Supabase client
├── pages/api/            # API routes
├── types/                # TypeScript type definitions
└── styles/               # Global styles
```

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/session` - Get current session

### Dashboard
- `GET /api/dashboard/stats` - Get dashboard statistics

### QR Codes
- `GET /api/qr` - List QR codes
- `POST /api/qr` - Create QR code
- `PUT /api/qr/[id]` - Update QR code
- `DELETE /api/qr/[id]` - Delete QR code
- `POST /api/qr/generate` - Bulk generate QR codes

### Customers
- `GET /api/customers` - List customers
- `GET /api/customers/[id]` - Get customer details
- `GET /api/customers/analytics` - Customer analytics

### Users
- `GET /api/users` - List users (Super Admin only)
- `POST /api/users` - Create user (Super Admin only)
- `PUT /api/users/[id]` - Update user (Super Admin only)
- `DELETE /api/users/[id]` - Delete user (Super Admin only)

### Export
- `POST /api/export/csv` - Export data as CSV
- `POST /api/export/pdf` - Export data as PDF

## User Roles

- **Super Admin**: Full system access including user management
- **Admin**: QR code and customer management, analytics access
- **Analyst**: Read-only access to analytics and customer data
- **QR Manager**: QR code management and basic customer data access

## Database Schema

The application uses the following main tables:

- `users` - User accounts
- `user_roles` - User role assignments
- `qr_codes` - QR code mappings
- `qr_code_scans` - QR code scan tracking
- `activity_logs` - User activity audit logs
- `system_metrics` - Dashboard metrics

## Development

### Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run start` - Start production server
- `npm run lint` - Run ESLint
- `npm run type-check` - Run TypeScript type checking

### Testing Database Connection

Test your database connection:
```bash
curl http://localhost:3000/api/health
```

## Security Features

- Role-based access control (RBAC)
- JWT token authentication
- Input validation with Zod
- SQL injection prevention
- XSS protection
- Rate limiting
- Audit logging

## Performance Optimizations

- Database connection pooling
- Query optimization with indexes
- Response caching
- Code splitting
- Image optimization
- Lazy loading

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License.