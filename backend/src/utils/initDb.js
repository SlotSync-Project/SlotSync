const { initDB, pool } = require('../config/db');

async function run() {
  console.log('Initializing SlotSync Database...');
  const success = await initDB();
  if (success) {
    console.log('Database initialization completed successfully.');
  } else {
    console.error('Database initialization failed.');
  }
  await pool.end();
  process.exit(success ? 0 : 1);
}

run();
