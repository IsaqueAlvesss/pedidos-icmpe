require('dotenv').config();
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');

async function createUser() {
  const [username, name, password, roleArg] = process.argv.slice(2);
  const role = roleArg || 'membro';

  if (!username || !name || !password) {
    console.log('Uso: node scripts/create-user.js <username> <nome> <senha> [role]');
    console.log('Ex: node scripts/create-user.js joao "João Silva" senha123 membro');
    process.exit(1);
  }

  if (!['membro', 'revisor', 'admin'].includes(role)) {
    console.log('Role inválida. Use membro, revisor ou admin.');
    process.exit(1);
  }

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    charset: process.env.DB_CHARSET || 'utf8mb4'
  });

  const [rows] = await connection.query('SELECT id FROM users WHERE username = ? LIMIT 1', [username]);
  if (rows.length > 0) {
    console.log('Usuário já existe.');
    await connection.end();
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const isActive = role !== 'membro';
  await connection.query(
    'INSERT INTO users (username, name, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?)',
    [username, name, passwordHash, role, isActive ? 1 : 0]
  );

  console.log(`Usuário criado: ${username} (${role}) - ativo: ${isActive ? 'sim' : 'nao'}`);
  await connection.end();
}

createUser().catch((err) => {
  console.error(err);
  process.exit(1);
});
