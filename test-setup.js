const { Database } = require('./src/lib/db.ts');
const { initializeDatabase } = require('./src/lib/init-db.ts');

async function testSetup() {
  try {
    console.log('Testing database setup...');
    
    // Test database connection
    const db = Database.getInstance();
    const isConnected = await db.testConnection();
    
    if (isConnected) {
      console.log('✅ Database connection successful');
    } else {
      console.log('❌ Database connection failed');
      return;
    }

    // Initialize database tables
    await initializeDatabase();
    console.log('✅ Database initialization completed');

    console.log('🎉 Setup completed successfully!');
  } catch (error) {
    console.error('❌ Setup failed:', error.message);
  }
}

testSetup();