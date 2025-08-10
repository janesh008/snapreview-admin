-- QR-based AI Review Platform Admin Panel - Additional Database Tables
-- This file contains the new tables required for the admin panel functionality
-- These tables integrate with your existing schema

-- User roles and permissions tables
CREATE TABLE user_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) NOT NULL CHECK (role IN ('super_admin', 'admin', 'analyst', 'qr_manager')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id) -- Each user can have only one role
);

CREATE TABLE role_permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role VARCHAR(50) NOT NULL CHECK (role IN ('super_admin', 'admin', 'analyst', 'qr_manager')),
    resource VARCHAR(100) NOT NULL, -- 'qr_codes', 'users', 'analytics', 'dashboard', 'customers'
    action VARCHAR(50) NOT NULL CHECK (action IN ('create', 'read', 'update', 'delete', 'export')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(role, resource, action)
);

-- QR code management tables
CREATE TABLE qr_codes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(8) UNIQUE NOT NULL, -- 8-character unique code
    business_id UUID REFERENCES businesses(id) ON DELETE SET NULL,
    target_url TEXT NOT NULL,
    full_url VARCHAR(255) NOT NULL, -- review.snapreview.ai/{code}
    is_active BOOLEAN DEFAULT true,
    scan_count INTEGER DEFAULT 0,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE qr_code_scans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qr_code_id UUID NOT NULL REFERENCES qr_codes(id) ON DELETE CASCADE,
    ip_address INET,
    user_agent TEXT,
    scanned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    location_data JSONB, -- Optional geolocation data
    referrer TEXT
);

-- Activity logging and audit trail
CREATE TABLE activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL, -- 'qr_code', 'user', 'business', 'export'
    resource_id UUID,
    details JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- System metrics for dashboard analytics
CREATE TABLE system_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    metric_name VARCHAR(100) NOT NULL,
    metric_value NUMERIC NOT NULL,
    metric_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(metric_name, metric_date)
);

-- QR code bulk import tracking
CREATE TABLE qr_bulk_imports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    filename VARCHAR(255) NOT NULL,
    total_records INTEGER NOT NULL,
    successful_imports INTEGER DEFAULT 0,
    failed_imports INTEGER DEFAULT 0,
    status VARCHAR(50) DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
    error_details JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for performance optimization
CREATE INDEX idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX idx_user_roles_role ON user_roles(role);

CREATE INDEX idx_qr_codes_code ON qr_codes(code);
CREATE INDEX idx_qr_codes_business_id ON qr_codes(business_id);
CREATE INDEX idx_qr_codes_created_by ON qr_codes(created_by);
CREATE INDEX idx_qr_codes_is_active ON qr_codes(is_active);
CREATE INDEX idx_qr_codes_created_at ON qr_codes(created_at);

CREATE INDEX idx_qr_code_scans_qr_code_id ON qr_code_scans(qr_code_id);
CREATE INDEX idx_qr_code_scans_scanned_at ON qr_code_scans(scanned_at);
CREATE INDEX idx_qr_code_scans_ip_address ON qr_code_scans(ip_address);

CREATE INDEX idx_activity_logs_user_id ON activity_logs(user_id);
CREATE INDEX idx_activity_logs_resource_type ON activity_logs(resource_type);
CREATE INDEX idx_activity_logs_created_at ON activity_logs(created_at);

CREATE INDEX idx_system_metrics_name_date ON system_metrics(metric_name, metric_date);
CREATE INDEX idx_system_metrics_date ON system_metrics(metric_date);

CREATE INDEX idx_qr_bulk_imports_user_id ON qr_bulk_imports(user_id);
CREATE INDEX idx_qr_bulk_imports_status ON qr_bulk_imports(status);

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
('super_admin', 'analytics', 'export'),
('super_admin', 'dashboard', 'read'),
('super_admin', 'customers', 'read'),
('super_admin', 'customers', 'export'),

-- Admin permissions (most access except user management)
('admin', 'qr_codes', 'create'),
('admin', 'qr_codes', 'read'),
('admin', 'qr_codes', 'update'),
('admin', 'qr_codes', 'delete'),
('admin', 'analytics', 'read'),
('admin', 'analytics', 'export'),
('admin', 'dashboard', 'read'),
('admin', 'customers', 'read'),
('admin', 'customers', 'export'),

-- Analyst permissions (read-only with export)
('analyst', 'analytics', 'read'),
('analyst', 'analytics', 'export'),
('analyst', 'dashboard', 'read'),
('analyst', 'customers', 'read'),
('analyst', 'customers', 'export'),
('analyst', 'qr_codes', 'read'),

-- QR Manager permissions (QR code management only)
('qr_manager', 'qr_codes', 'create'),
('qr_manager', 'qr_codes', 'read'),
('qr_manager', 'qr_codes', 'update'),
('qr_manager', 'qr_codes', 'delete'),
('qr_manager', 'dashboard', 'read');

-- Triggers for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_user_roles_updated_at BEFORE UPDATE ON user_roles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_qr_codes_updated_at BEFORE UPDATE ON qr_codes FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to generate unique 8-character codes
CREATE OR REPLACE FUNCTION generate_unique_qr_code()
RETURNS VARCHAR(8) AS $$
DECLARE
    new_code VARCHAR(8);
    code_exists BOOLEAN;
BEGIN
    LOOP
        -- Generate random 8-character alphanumeric code
        new_code := upper(substring(md5(random()::text) from 1 for 8));
        
        -- Check if code already exists
        SELECT EXISTS(SELECT 1 FROM qr_codes WHERE code = new_code) INTO code_exists;
        
        -- Exit loop if code is unique
        IF NOT code_exists THEN
            EXIT;
        END IF;
    END LOOP;
    
    RETURN new_code;
END;
$$ LANGUAGE plpgsql;

-- Function to update QR code scan count
CREATE OR REPLACE FUNCTION increment_qr_scan_count()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE qr_codes 
    SET scan_count = scan_count + 1 
    WHERE id = NEW.qr_code_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_increment_scan_count 
    AFTER INSERT ON qr_code_scans 
    FOR EACH ROW 
    EXECUTE FUNCTION increment_qr_scan_count();

-- Views for common queries
CREATE VIEW qr_codes_with_business AS
SELECT 
    qc.*,
    b.name as business_name,
    b.address as business_address,
    bt.name as business_type,
    u.name as created_by_name
FROM qr_codes qc
LEFT JOIN businesses b ON qc.business_id = b.id
LEFT JOIN business_types bt ON b.business_type_id = bt.id
LEFT JOIN users u ON qc.created_by = u.id;

CREATE VIEW dashboard_stats AS
SELECT 
    (SELECT COUNT(*) FROM businesses) as total_customers,
    (SELECT COUNT(*) FROM qr_codes) as total_qr_codes,
    (SELECT COUNT(*) FROM qr_codes WHERE is_active = true) as active_qr_codes,
    (SELECT COUNT(*) FROM reviews WHERE rating >= 4) as total_positive_reviews,
    (SELECT SUM(scan_count) FROM qr_codes) as total_qr_scans;

-- Sample data for testing (optional)
-- INSERT INTO user_roles (user_id, role) 
-- SELECT id, 'super_admin' FROM users LIMIT 1;