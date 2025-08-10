const { Pool } = require('pg');
require('dotenv').config();

// Database configuration
const dbConfig = {
  host: process.env.POSTGRES_HOST,
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DATABASE,
  port: parseInt(process.env.POSTGRES_PORT || '5432'),
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
};

async function initializeDatabase() {
  const pool = new Pool(dbConfig);
  
  try {
    console.log('🔄 Connecting to database...');
    
    // Test connection
    await pool.query('SELECT 1');
    console.log('✅ Database connection successful');

    console.log('🔄 Creating tables...');

    // Drop and recreate role_permissions table to avoid constraint issues
    await pool.query('DROP TABLE IF EXISTS role_permissions CASCADE');
    console.log('✅ Dropped existing role_permissions table');

    // Create user_roles table if it doesn't exist
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_roles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        role VARCHAR(50) NOT NULL CHECK (role IN ('super_admin', 'admin', 'analyst', 'qr_manager')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(user_id)
      )
    `);
    console.log('✅ user_roles table created');

    // Create role_permissions table if it doesn't exist
    await pool.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        role VARCHAR(50) NOT NULL,
        resource VARCHAR(100) NOT NULL,
        action VARCHAR(50) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(role, resource, action)
      )
    `);
    console.log('✅ role_permissions table created');

    // Create qr_codes table if it doesn't exist
    await pool.query(`
      CREATE TABLE IF NOT EXISTS qr_codes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(8) UNIQUE NOT NULL,
        business_id UUID,
        target_url TEXT NOT NULL,
        full_url VARCHAR(255) NOT NULL,
        is_active BOOLEAN DEFAULT true,
        scan_count INTEGER DEFAULT 0,
        created_by UUID,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
    console.log('✅ qr_codes table created');

    // Create index on qr_codes.code for fast lookups
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_qr_codes_code ON qr_codes(code)
    `);
    console.log('✅ qr_codes index created');

    // Create qr_code_scans table if it doesn't exist
    await pool.query(`
      CREATE TABLE IF NOT EXISTS qr_code_scans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        qr_code_id UUID REFERENCES qr_codes(id) ON DELETE CASCADE,
        ip_address INET,
        user_agent TEXT,
        scanned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        location_data JSONB
      )
    `);
    console.log('✅ qr_code_scans table created');

    // Create activity_logs table if it doesn't exist
    await pool.query(`
      CREATE TABLE IF NOT EXISTS activity_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID,
        action VARCHAR(100) NOT NULL,
        resource_type VARCHAR(50) NOT NULL,
        resource_id UUID,
        details JSONB,
        ip_address INET,
        user_agent TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);
    console.log('✅ activity_logs table created');

    // Create system_metrics table if it doesn't exist
    await pool.query(`
      CREATE TABLE IF NOT EXISTS system_metrics (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        metric_name VARCHAR(100) NOT NULL,
        metric_value NUMERIC NOT NULL,
        metric_date DATE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(metric_name, metric_date)
      )
    `);
    console.log('✅ system_metrics table created');

    console.log('🔄 Inserting default permissions...');

    // Insert default role permissions
    const defaultPermissions = [
      // Super Admin - full access
      { role: 'super_admin', resource: 'all', action: 'all' },
      
      // Admin - most access except user management
      { role: 'admin', resource: 'qr_codes', action: 'create' },
      { role: 'admin', resource: 'qr_codes', action: 'read' },
      { role: 'admin', resource: 'qr_codes', action: 'update' },
      { role: 'admin', resource: 'qr_codes', action: 'delete' },
      { role: 'admin', resource: 'customers', action: 'create' },
      { role: 'admin', resource: 'customers', action: 'read' },
      { role: 'admin', resource: 'customers', action: 'update' },
      { role: 'admin', resource: 'customers', action: 'delete' },
      { role: 'admin', resource: 'analytics', action: 'read' },
      { role: 'admin', resource: 'export', action: 'create' },
      { role: 'admin', resource: 'export', action: 'read' },
      
      // Analyst - read-only access
      { role: 'analyst', resource: 'customers', action: 'read' },
      { role: 'analyst', resource: 'analytics', action: 'read' },
      { role: 'analyst', resource: 'export', action: 'read' },
      
      // QR Manager - QR code management only
      { role: 'qr_manager', resource: 'qr_codes', action: 'create' },
      { role: 'qr_manager', resource: 'qr_codes', action: 'read' },
      { role: 'qr_manager', resource: 'qr_codes', action: 'update' },
      { role: 'qr_manager', resource: 'qr_codes', action: 'delete' },
      { role: 'qr_manager', resource: 'customers', action: 'read' },
    ];

    for (const permission of defaultPermissions) {
      await pool.query(`
        INSERT INTO role_permissions (role, resource, action)
        VALUES ($1, $2, $3)
        ON CONFLICT (role, resource, action) DO NOTHING
      `, [permission.role, permission.resource, permission.action]);
    }
    console.log('✅ Default permissions inserted');

    console.log('🎉 Database initialization completed successfully!');
    
  } catch (error) {
    console.error('❌ Database initialization failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

initializeDatabase();