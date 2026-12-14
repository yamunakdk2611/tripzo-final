import pool from "../db.js";

const LINK = /^\/[A-Za-z0-9/_\-.?=&%]*$/;

const Notification = {
  /**
   * Adds an in-app notification. Pass the transaction's connection so the notice is saved only if the change
   * it describes is saved too. Accounts without a user (guest bookings) are skipped.
   */
  async create(connection, { userId, category, title, body = null, link = null }) {
    if (!userId) return;
    await connection.execute(
      "INSERT INTO notifications (user_id, category, title, body, link_url) VALUES (?, ?, ?, ?, ?)",
      [userId, String(category).slice(0, 40), String(title).slice(0, 180), body ? String(body).slice(0, 500) : null, link && LINK.test(link) ? link : null],
    );
  },

  async list(userId, limit = 30) {
    const [rows] = await pool.query(
      `SELECT id, category, title, body, link_url AS link, read_at IS NOT NULL AS isRead, created_at AS createdAt
       FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?`,
      [userId, Math.min(100, Math.max(1, Number(limit) || 30))],
    );
    const [[{ unread }]] = await pool.execute("SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND read_at IS NULL", [userId]);
    return { unread: Number(unread), items: rows.map((row) => ({ ...row, id: Number(row.id), isRead: Boolean(Number(row.isRead)) })) };
  },

  async markRead(userId, ids) {
    if (ids === "all") {
      await pool.execute("UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL", [userId]);
      return;
    }
    const list = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 100);
    if (!list.length) return;
    await pool.query("UPDATE notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL AND id IN (?)", [userId, list]);
  },
};

export default Notification;
