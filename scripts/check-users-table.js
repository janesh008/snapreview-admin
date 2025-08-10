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

async function checkUsersTable() {
  const pool = new Pool(dbConfig);
  
  try {
    console.log('🔄 Connecting to database...');
    
    // Test connection
    await pool.query('SELECT 1');
    console.log('✅ Database connection successful');

    // Check if users table exists and get its structure
    const tableInfo = await pool.query(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'users'
      ORDER BY ordinal_position;
    `);

    if (tableInfo.rows.length === 0) {
      console.log('❌ Users table does not exist');
      return;
    }

    console.log('✅ Users table structure:');
    console.table(tableInfo.rows);

    // Check existing users
    const users = await pool.query('SELECT id, email, name, created_at FROM users LIMIT 5');
    console.log('\n📊 Existing users:');
    if (users.rows.length === 0) {
      console.log('No users found in the database');
    } else {
      console.table(users.rows);
    }

    // Check user roles
    const roles = await pool.query(`
      SELECT ur.role, u.email, u.name 
      FROM user_roles ur 
      JOIN users u ON ur.user_id = u.id 
      LIMIT 5
    `);
    console.log('\n👤 User roles:');
    if (roles.rows.length === 0) {
      console.log('No user roles found in the database');
    } else {
      console.table(roles.rows);
    }
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await pool.end();
  }
}

checkUsersTable();