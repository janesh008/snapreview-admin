const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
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

async function setUserPassword() {
  const pool = new Pool(dbConfig);
  
  try {
    console.log('🔄 Connecting to database...');
    
    // Test connection
    await pool.query('SELECT 1');
    console.log('✅ Database connection successful');

    // Get the first user (super admin)
    const userResult = await pool.query(`
      SELECT u.id, u.email, u.name, ur.role 
      FROM users u 
      JOIN user_roles ur ON u.id = ur.user_id 
      WHERE ur.role = 'super_admin' 
      LIMIT 1
    `);

    if (userResult.rows.length === 0) {
      console.log('❌ No super admin user found');
      return;
    }

    const user = userResult.rows[0];
    const testPassword = 'admin123';

    console.log(`🔄 Setting password for user: ${user.email}`);

    // Hash password
    const hashedPassword = await bcrypt.hash(testPassword, 12);

    // Update user password
    await pool.query(`
      UPDATE users 
      SET password = $1, updated_at = NOW() 
      WHERE id = $2
    `, [hashedPassword, user.id]);

    console.log('✅ Password set successfully!');
    console.log('');
    console.log('🎉 Login Credentials:');
    console.log('📧 Email:', user.email);
    console.log('🔑 Password:', testPassword);
    console.log('👤 Role:', user.role);
    console.log('');
    console.log('You can now login to the admin panel with these credentials.');
    
  } catch (error) {
    console.error('❌ Error setting password:', error);
  } finally {
    await pool.end();
  }
}

setUserPassword();