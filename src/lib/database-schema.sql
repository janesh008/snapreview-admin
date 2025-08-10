-- QR Admin Panel Database Schema
-- This file contains the database schema for the QR-based AI Review Platform Admin Panel

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (enhanced from existing schema)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    image TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- User roles table
CREATE TABLE IF NOT EXISTS user_roles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL CHECK (role IN ('super_admin', 'admin', 'analyst', 'qr_manager')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id) -- Each user can have only one role
);

-- Role permissions table
CREATE TABLE IF NOT EXISTS role_permissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    role VARCHAR(50) NOT NULL,
    resource VARCHAR(100) NOT NULL,
    action VARCHAR(50) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(role, resource, action)
);

-- Business types table (if not exists from original schema)
CREATE TABLE IF NOT EXISTS business_types (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Businesses table (enhanced from existing schema)
CREATE TABLE IF NOT EXISTS businesses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    business_type_id UUID REFERENCES business_types(id),
    address TEXT,
    email VARCHAR(255),
    phone VARCHAR(50),
    website VARCHAR(255),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- QR codes table
CREATE TABLE IF NOT EXISTS qr_codes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code VARCHAR(8) UNIQUE NOT NULL,
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    target_url TEXT NOT NULL,
    full_url VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT true,
    scan_count INTEGER DEFAULT 0,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- QR code scans tracking
CREATE TABLE IF NOT EXISTS qr_code_scans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    qr_code_id UUID NOT NULL REFERENCES qr_codes(id) ON DELETE CASCADE,
    ip_address INET,
    user_agent TEXT,
    scanned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    location_data JSONB
);

-- Reviews table (if not exists from original schema)
CREATE TABLE IF NOT EXISTS reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    review_text TEXT,
    reviewer_name VARCHAR(255),
    reviewer_email VARCHAR(255),
    is_verified BOOLEAN DEFAULT false,
    is_published BOOLEAN DEFAULT false,
    source VARCHAR(50) DEFAULT 'qr_scan',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Activity logs table
CREATE TABLE IF NOT EXISTS activity_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    resource_id UUID,
    details JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- System metrics for dashboard
CREATE TABLE IF NOT EXISTS system_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    metric_name VARCHAR(100) NOT NULL,
    metric_value NUMERIC NOT NULL,
    metric_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(metric_name, metric_date)
);

-- Export jobs table for tracking data exports
CREATE TABLE IF NOT EXISTS export_jobs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN ('customers', 'qr_codes', 'analytics')),
    format VARCHAR(10) NOT NULL CHECK (format IN ('csv', 'pdf')),
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    progress INTEGER DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
    filename VARCHAR(255),
    file_size INTEGER,
    download_url TEXT,
    error_message TEXT,
    filters JSONB,
    columns JSONB,
    rows_exported INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role);
CREATE INDEX IF NOT EXISTS idx_businesses_name ON businesses(name);
CREATE INDEX IF NOT EXISTS idx_businesses_type ON businesses(business_type_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_code ON qr_codes(code);
CREATE INDEX IF NOT EXISTS idx_qr_codes_business_id ON qr_codes(business_id);
CREATE INDEX IF NOT EXISTS idx_qr_codes_active ON qr_codes(is_active);
CREATE INDEX IF NOT EXISTS idx_qr_code_scans_qr_id ON qr_code_scans(qr_code_id);
CREATE INDEX IF NOT EXISTS idx_qr_code_scans_date ON qr_code_scans(scanned_at);
CREATE INDEX IF NOT EXISTS idx_reviews_business_id ON reviews(business_id);
CREATE INDEX IF NOT EXISTS idx_reviews_rating ON reviews(rating);
CREATE INDEX IF NOT EXISTS idx_reviews_created_at ON reviews(created_at);
CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_resource ON activity_logs(resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_system_metrics_name_date ON system_metrics(metric_name, metric_date);
CREATE INDEX IF NOT EXISTS idx_export_jobs_user_id ON export_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_export_jobs_status ON export_jobs(status);
CREATE INDEX IF NOT EXISTS idx_export_jobs_created_at ON export_jobs(created_at);

-- Insert default business types
INSERT INTO business_types (name, description) VALUES
    ('Restaurant', 'Food service establishments'),
    ('Retail', 'Retail stores and shops'),
    ('Healthcare', 'Medical and healthcare services'),
    ('Automotive', 'Car dealerships and auto services'),
    ('Beauty & Wellness', 'Salons, spas, and wellness centers'),
    ('Professional Services', 'Legal, accounting, consulting services'),
    ('Entertainment', 'Entertainment venues and services'),
    ('Education', 'Schools and educational institutions'),
    ('Real Estate', 'Real estate agencies and services'),
    ('Other', 'Other business types')
ON CONFLICT (name) DO NOTHING;

-- Insert default role permissions
INSERT INTO role_permissions (role, resource, action) VALUES
    -- Super Admin permissions (full access)
    ('super_admin', 'users', 'create'),
    ('super_admin', 'users', 'read'),
    ('super_admin', 'users', 'update'),
    ('super_admin', 'users', 'delete'),
    ('super_admin', 'qr_codes', 'create'),
    ('super_admin', 'qr_codes', 'read'),
    ('super_admin', 'qr_codes', 'update'),
    ('super_admin', 'qr_codes', 'delete'),
    ('super_admin', 'analytics', 'read'),
    ('super_admin', 'export', 'create'),
    ('super_admin', 'dashboard', 'read'),
    
    -- Admin permissions
    ('admin', 'users', 'read'),
    ('admin', 'users', 'update'),
    ('admin', 'qr_codes', 'create'),
    ('admin', 'qr_codes', 'read'),
    ('admin', 'qr_codes', 'update'),
    ('admin', 'qr_codes', 'delete'),
    ('admin', 'analytics', 'read'),
    ('admin', 'export', 'create'),
    ('admin', 'dashboard', 'read'),
    
    -- Analyst permissions
    ('analyst', 'analytics', 'read'),
    ('analyst', 'export', 'create'),
    ('analyst', 'dashboard', 'read'),
    
    -- QR Manager permissions
    ('qr_manager', 'qr_codes', 'create'),
    ('qr_manager', 'qr_codes', 'read'),
    ('qr_manager', 'qr_codes', 'update'),
    ('qr_manager', 'qr_codes', 'delete'),
    ('qr_manager', 'dashboard', 'read')
ON CONFLICT (role, resource, action) DO NOTHING;

-- Create a default super admin user (password: 'admin123')
-- Note: In production, this should be changed immediately
INSERT INTO users (email, name, password_hash) VALUES
    ('admin@snapreview.ai', 'System Administrator', '$2b$10$rOzJqQZJqQZJqQZJqQZJqOzJqQZJqQZJqQZJqQZJqQZJqQZJqQZJq')
ON CONFLICT (email) DO NOTHING;

-- Assign super admin role to the default user
INSERT INTO user_roles (user_id, role)
SELECT u.id, 'super_admin'
FROM users u
WHERE u.email = 'admin@snapreview.ai'
ON CONFLICT (user_id) DO NOTHING;