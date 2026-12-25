import pool from "../db.js";
import HttpError from "../utils/HttpError.js";

const COLUMNS = `id, page_key AS pageKey, title, subtitle, background_image AS backgroundImage,
  foreground_image AS foregroundImage, background_image_credit AS backgroundImageCredit,
  background_image_source_url AS backgroundImageSourceUrl, button_text AS buttonText,
  button_link AS buttonLink, secondary_button_text AS secondaryButtonText,
  secondary_button_link AS secondaryButtonLink, is_active AS isActive,
  display_order AS displayOrder, start_at AS startAt, end_at AS endAt,
  created_at AS createdAt, updated_at AS updatedAt`;

const COLUMN_NAMES = {
  pageKey: "page_key",
  title: "title",
  subtitle: "subtitle",
  backgroundImage: "background_image",
  foregroundImage: "foreground_image",
  backgroundImageCredit: "background_image_credit",
  backgroundImageSourceUrl: "background_image_source_url",
  buttonText: "button_text",
  buttonLink: "button_link",
  secondaryButtonText: "secondary_button_text",
  secondaryButtonLink: "secondary_button_link",
  isActive: "is_active",
  displayOrder: "display_order",
  startAt: "start_at",
  endAt: "end_at",
};
const VALUES = Object.keys(COLUMN_NAMES);

const PageBanner = {
  async activeForPage(pageKey) {
    const [rows] = await pool.execute(
      `SELECT ${COLUMNS} FROM page_banners
       WHERE page_key = ? AND is_active = 1
         AND (start_at IS NULL OR start_at <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 345 MINUTE))
         AND (end_at IS NULL OR end_at >= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 345 MINUTE))
       ORDER BY display_order, id DESC
       LIMIT 1`,
      [pageKey],
    );
    return rows[0] || null;
  },

  async listActive() {
    const [rows] = await pool.query(
      `SELECT ${COLUMNS} FROM page_banners
       WHERE is_active = 1
         AND (start_at IS NULL OR start_at <= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 345 MINUTE))
         AND (end_at IS NULL OR end_at >= DATE_ADD(UTC_TIMESTAMP(), INTERVAL 345 MINUTE))
       ORDER BY page_key, display_order, id DESC`,
    );
    return rows;
  },

  async listAdmin() {
    const [rows] = await pool.query(
      `SELECT ${COLUMNS} FROM page_banners ORDER BY page_key, display_order, id DESC`,
    );
    return rows;
  },

  async byId(id) {
    const [rows] = await pool.execute(`SELECT ${COLUMNS} FROM page_banners WHERE id = ?`, [id]);
    return rows[0] || null;
  },

  async create(banner) {
    const placeholders = VALUES.map(() => "?").join(", ");
    const columns = VALUES.map((key) => COLUMN_NAMES[key]).join(", ");
    try {
      const [result] = await pool.execute(
        `INSERT INTO page_banners (${columns}) VALUES (${placeholders})`,
        VALUES.map((key) => banner[key]),
      );
      return this.byId(result.insertId);
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        throw new HttpError(409, "A banner already exists for this page.");
      }
      throw error;
    }
  },

  async update(id, banner) {
    const existing = await this.byId(id);
    if (!existing) throw new HttpError(404, "Banner not found.");
    const assignments = VALUES.map((key) => COLUMN_NAMES[key]);
    try {
      await pool.execute(
        `UPDATE page_banners SET ${assignments.map((column) => `${column} = ?`).join(", ")} WHERE id = ?`,
        [...VALUES.map((key) => banner[key]), id],
      );
      return this.byId(id);
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        throw new HttpError(409, "A banner already exists for this page.");
      }
      throw error;
    }
  },

  async setActive(id, isActive) {
    const existing = await this.byId(id);
    if (!existing) throw new HttpError(404, "Banner not found.");
    await pool.execute("UPDATE page_banners SET is_active = ? WHERE id = ?", [isActive ? 1 : 0, id]);
    return this.byId(id);
  },

  async delete(id) {
    const [result] = await pool.execute("DELETE FROM page_banners WHERE id = ?", [id]);
    if (!result.affectedRows) throw new HttpError(404, "Banner not found.");
  },
};

export default PageBanner;
