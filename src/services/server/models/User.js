import pool from "../db.js";

const USER_COLUMNS = `id, full_name AS fullName, email, phone, role, account_status AS accountStatus, created_at AS createdAt`;

const User = {
  async findByEmail(email) {
    const [rows] = await pool.execute(
      `SELECT ${USER_COLUMNS}, password_hash AS passwordHash FROM users WHERE email = ? LIMIT 1`, [email],
    );
    return rows[0] || null;
  },
  async findById(id, connection = pool) {
    const [rows] = await connection.execute(`SELECT ${USER_COLUMNS} FROM users WHERE id = ? LIMIT 1`, [id]);
    return rows[0] || null;
  },
  async createCustomer({ fullName, email, passwordHash, phone = null }) {
    return this.create({ fullName, email, passwordHash, phone, role: "customer" });
  },
  /** Creates an active account. Drivers and providers still need an approved profile before they can operate. */
  async create({ fullName, email, passwordHash, phone = null, role }, connection = pool) {
    if (!["customer", "driver", "provider"].includes(role)) throw new Error(`Refusing to create a ${role} account.`);
    const [result] = await connection.execute(
      `INSERT INTO users (full_name, email, phone, password_hash, role, account_status) VALUES (?, ?, ?, ?, ?, 'active')`,
      [fullName, email, phone, passwordHash, role],
    );
    return result.insertId;
  },
  async updateProfile(id, { fullName, phone }) {
    await pool.execute("UPDATE users SET full_name = ?, phone = ? WHERE id = ?", [fullName, phone, id]);
    return this.findById(id);
  },
  async passwordHash(id) {
    const [rows] = await pool.execute("SELECT password_hash AS passwordHash FROM users WHERE id = ? LIMIT 1", [id]);
    return rows[0]?.passwordHash || null;
  },
  async setPassword(id, passwordHash) {
    await pool.execute("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, id]);
  },
};

export default User;
