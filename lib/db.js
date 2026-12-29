'use strict';

let pool;

function getDb() {
  if (pool) return pool;
  const { TIDB_HOST, TIDB_USER, TIDB_PASSWORD, TIDB_DATABASE, TIDB_PORT, TIDB_SSL_CA } = process.env;
  const port = Number(TIDB_PORT || 4000);
  if (!TIDB_HOST || !TIDB_USER || !TIDB_PASSWORD || !TIDB_DATABASE ||
      !Number.isInteger(port) || port < 1 || port > 65535) {
    const error = new Error('TiDB environment variables are incomplete');
    error.code = 'DB_CONFIG';
    throw error;
  }
  const mysql = require('mysql2/promise');
  const ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: true, verifyIdentity: true };
  if (TIDB_SSL_CA) ssl.ca = TIDB_SSL_CA.replace(/\\n/g, '\n');
  pool = mysql.createPool({
    host: TIDB_HOST, port, user: TIDB_USER, password: TIDB_PASSWORD,
    database: TIDB_DATABASE, ssl,
    waitForConnections: true, connectionLimit: 2, queueLimit: 20,
    connectTimeout: 10000, enableKeepAlive: true
  });
  return pool;
}

module.exports = { getDb };
