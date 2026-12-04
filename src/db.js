require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  charset: process.env.DB_CHARSET || 'utf8mb4',
  serverPublicKey: process.env.DB_SERVER_PUBLIC_KEY_BASE64
    ? Buffer.from(process.env.DB_SERVER_PUBLIC_KEY_BASE64, 'base64') : undefined,
  connectionLimit: 10,
  waitForConnections: true
});

module.exports = pool;
