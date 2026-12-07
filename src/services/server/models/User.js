import pool from "../db.js";

const User = {
  async findByEmail(email) {
    const [rows] = await pool.execute(
      `SELECT id, full_name AS fullName, email, password_hash AS passwordHash,
              role, account_status AS accountStatus
       FROM users WHERE email = ? LIMIT 1`, [email],
    );
    return rows[0] || null;
  },
  async findById(id) {
    const [rows] = await pool.execute(
      `SELECT id, full_name AS fullName, email, role,
              account_status AS accountStatus
       FROM users WHERE id = ? LIMIT 1`, [id],
    );
    return rows[0] || null;
  },
  async createCustomer({ fullName, email, passwordHash }) {
    const [result] = await pool.execute(
      `INSERT INTO users (full_name, email, password_hash, role, account_status)
       VALUES (?, ?, ?, 'customer', 'active')`,
      [fullName, email, passwordHash],
    );
    return result.insertId;
  },
};

export default User;
