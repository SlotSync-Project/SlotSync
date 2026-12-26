const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config({
  path: path.resolve(__dirname, '..', '..', '.env'),
  override: true,
});

const dbConfig = {
  // Hosted databases such as Neon require an encrypted connection
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  user: process.env.DB_USER || 'postgres',
  password: String(process.env.DB_PASSWORD || '1234'),
  database: process.env.DB_NAME || 'SlotSyncDB',
};

const pool = new Pool(dbConfig);

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client:', err);
});

async function ensureDatabaseExists() {
  const adminPool = new Pool({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    database: 'postgres',
    ssl: dbConfig.ssl,
    connectionTimeoutMillis: 5000,
  });

  try {
    const res = await adminPool.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`,
      [dbConfig.database]
    );

    if (res.rowCount === 0) {
      console.log(`Database "${dbConfig.database}" does not exist. Creating...`);
      const safeDbName = dbConfig.database.replace(/[^a-zA-Z0-9_]/g, '');
      await adminPool.query(`CREATE DATABASE "${safeDbName}"`);
      console.log(`Database "${safeDbName}" created successfully.`);
    }
  } catch (err) {
    console.warn(`[DB Check] Could not verify/create DB via admin pool: ${err.message}`);
  } finally {
    await adminPool.end().catch(() => {});
  }
}

async function initDB() {
  try {
    await ensureDatabaseExists();

    const client = await pool.connect();
    console.log(`[PostgreSQL] Connected successfully to database: ${dbConfig.database}`);

    const schemaPath = path.join(__dirname, '..', 'utils', 'schema.sql');
    if (fs.existsSync(schemaPath)) {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await client.query(schemaSql);
      console.log('[PostgreSQL] Database schema verified and initialized.');
    }

    client.release();
    return true;
  } catch (err) {
    console.error('--------------------------------------------------');
    console.error('⚠️ [PostgreSQL Connection Error]');
    console.error(`Error details: ${err.message}`);
    console.error('Please verify:');
    console.error(`1. PostgreSQL service is running on ${dbConfig.host}:${dbConfig.port}`);
    console.error(`2. Database credentials in backend/.env match your local PostgreSQL setup`);
    console.error('--------------------------------------------------');
    return false;
  }
}

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
  initDB,
};
