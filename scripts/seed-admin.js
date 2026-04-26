require('dotenv').config();
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');

async function seedAdmin() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    charset: process.env.DB_CHARSET || 'utf8mb4'
  });

  const [rows] = await connection.query('SELECT id FROM users WHERE username = ? LIMIT 1', ['admin']);
  if (rows.length > 0) {
    console.log('Admin já existe.');
    await connection.end();
    return;
  }

  const passwordHash = await bcrypt.hash('admin123', 10);
  await connection.query(
    'INSERT INTO users (username, name, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?)',
    ['admin', 'Administrador', passwordHash, 'admin', 1]
  );

  console.log('Admin criado: admin / admin123');
  await connection.end();
}

seedAdmin().catch((err) => {
  console.error(err);
  process.exit(1);
});
