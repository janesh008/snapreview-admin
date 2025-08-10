import { db } from './db';

// Database initialization and table creation
export async function initializeDatabase() {
  try {
    console.log('Initializing database...');

    // Test connection first
    const isConnected = await db.testConnection();
    if (!isConnected) {
      throw new Error('Failed to connect to database');
    }

    console.log('Database connection successful');

    // Create user_roles table if it doesn't exist
    await db.query(`
      CREATE TABLE IF NOT EXISTS user_roles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        role VARCHAR(50) NOT NULL CHECK (role IN ('super_admin', 'admin', 'analyst', 'qr_manager')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(user_id)
      )
    `);

    // Create role_permissions table if it doesn't exist
    await db.query(`
      CREATE TABLE IF NOT EXISTS role_permissions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        role VARCHAR(50) NOT NULL,
        resource VARCHAR(100) NOT NULL,
        action VARCHAR(50) NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(role, resource, action)
      )
    `);

    // Create qr_codes table if it doesn't exist
    await db.query(`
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

    // Create index on qr_codes.code for fast lookups
    await db.query(`
      CREATE INDEX IF NOT EXISTS idx_qr_codes_code ON qr_codes(code)
    `);

    // Create qr_code_scans table if it doesn't exist
    await db.query(`
      CREATE TABLE IF NOT EXISTS qr_code_scans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        qr_code_id UUID REFERENCES qr_codes(id) ON DELETE CASCADE,
        ip_address INET,
        user_agent TEXT,
        scanned_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        location_data JSONB
      )
    `);

    // Create activity_logs table if it doesn't exist
    await db.query(`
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

    // Create system_metrics table if it doesn't exist
    await db.query(`
      CREATE TABLE IF NOT EXISTS system_metrics (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        metric_name VARCHAR(100) NOT NULL,
        metric_value NUMERIC NOT NULL,
        metric_date DATE NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        UNIQUE(metric_name, metric_date)
      )
    `);

    // Insert default role permissions
    const defaultPermissions = [
      // Super Admin - full access
      { role: 'super_admin', resource: '*', action: '*' },
      
      // Admin - most access except user management
      { role: 'admin', resource: 'qr_codes', action: '*' },
      { role: 'admin', resource: 'customers', action: '*' },
      { role: 'admin', resource: 'analytics', action: 'read' },
      { role: 'admin', resource: 'export', action: '*' },
      
      // Analyst - read-only access
      { role: 'analyst', resource: 'customers', action: 'read' },
      { role: 'analyst', resource: 'analytics', action: 'read' },
      { role: 'analyst', resource: 'export', action: 'read' },
      
      // QR Manager - QR code management only
      { role: 'qr_manager', resource: 'qr_codes', action: '*' },
      { role: 'qr_manager', resource: 'customers', action: 'read' },
    ];

    for (const permission of defaultPermissions) {
      await db.query(`
        INSERT INTO role_permissions (role, resource, action)
        VALUES ($1, $2, $3)
        ON CONFLICT (role, resource, action) DO NOTHING
      `, [permission.role, permission.resource, permission.action]);
    }

    console.log('Database initialization completed successfully');
    return true;
  } catch (error) {
    console.error('Database initialization failed:', error);
    throw error;
  }
}

// Function to check if tables exist
export async function checkTablesExist(): Promise<boolean> {
  try {
    const tables = ['user_roles', 'qr_codes', 'qr_code_scans', 'activity_logs', 'system_metrics'];
    
    for (const table of tables) {
      const result = await db.queryOne(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = $1
        )
      `, [table]);
      
      if (!result?.exists) {
        return false;
      }
    }
    
    return true;
  } catch (error) {
    console.error('Error checking tables:', error);
    return false;
  }
}