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

async function createTestUser() {
  const pool = new Pool(dbConfig);
  
  try {
    console.log('🔄 Connecting to database...');
    
    // Test connection
    await pool.query('SELECT 1');
    console.log('✅ Database connection successful');

    // Check if users table exists
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'users'
      );
    `);

    if (!tableCheck.rows[0].exists) {
      console.log('❌ Users table does not exist. Please run database initialization first.');
      console.log('Run: npm run db:init');
      process.exit(1);
    }

    // Check existing users and assign roles
    const existingUsers = await pool.query('SELECT id, email, name FROM users ORDER BY created_at LIMIT 5');
    
    if (existingUsers.rows.length === 0) {
      console.log('❌ No users found in database. Please login via Google OAuth first.');
      return;
    }

    console.log('📋 Found existing users:');
    existingUsers.rows.forEach((user, index) => {
      console.log(`${index + 1}. ${user.email} (${user.name})`);
    });

    // Check if any users already have roles
    const usersWithRoles = await pool.query(`
      SELECT u.email, ur.role 
      FROM users u 
      JOIN user_roles ur ON u.id = ur.user_id
    `);

    if (usersWithRoles.rows.length > 0) {
      console.log('\n👤 Users with existing roles:');
      usersWithRoles.rows.forEach(user => {
        console.log(`- ${user.email}: ${user.role}`);
      });
      console.log('\nYou can login with any of these users.');
      return;
    }

    // Assign super_admin role to the first user
    const firstUser = existingUsers.rows[0];
    console.log(`\n🔄 Assigning super_admin role to: ${firstUser.email}`);

    await pool.query(`
      INSERT INTO user_roles (user_id, role, created_at, updated_at)
      VALUES ($1, $2, NOW(), NOW())
      ON CONFLICT (user_id) DO UPDATE SET role = $2, updated_at = NOW()
    `, [firstUser.id, 'super_admin']);

    console.log('✅ Super admin role assigned successfully!');

    // Assign admin role to the second user if exists
    if (existingUsers.rows.length > 1) {
      const secondUser = existingUsers.rows[1];
      console.log(`🔄 Assigning admin role to: ${secondUser.email}`);

      await pool.query(`
        INSERT INTO user_roles (user_id, role, created_at, updated_at)
        VALUES ($1, $2, NOW(), NOW())
        ON CONFLICT (user_id) DO UPDATE SET role = $2, updated_at = NOW()
      `, [secondUser.id, 'admin']);

      console.log('✅ Admin role assigned successfully!');
    }

    console.log('\n🎉 User roles assigned successfully!');
    console.log('\n📧 Login Credentials:');
    console.log(`Super Admin: ${firstUser.email}`);
    if (existingUsers.rows.length > 1) {
      console.log(`Admin: ${existingUsers.rows[1].email}`);
    }
    console.log('\n🔑 Authentication: Use Google OAuth login');
    console.log('You can now login to the admin panel with these Google accounts.');
    
  } catch (error) {
    console.error('❌ Failed to create test user:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

createTestUser();