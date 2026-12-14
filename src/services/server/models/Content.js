import pool from "../db.js";
import HttpError from "../utils/HttpError.js";

export const TESTIMONIAL_SERVICES = ["general", "flight", "hotel", "taxi"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TESTIMONIAL_COLUMNS = `id, author_name AS authorName, author_location AS authorLocation, avatar_url AS avatarUrl,
  rating, quote, service, is_published AS published, sort_order AS sortOrder, created_at AS createdAt`;

const text = (value, max, label, required = false) => {
  const result = String(value ?? "").trim();
  if (required && !result) throw new HttpError(400, `${label} is required.`);
  if (result.length > max) throw new HttpError(400, `${label} must be at most ${max} characters.`);
  return result || null;
};

const httpUrl = (value) => {
  const result = text(value, 500, "Avatar URL");
  if (!result) return null;
  try {
    const url = new URL(result);
    if (url.protocol === "http:" || url.protocol === "https:") return result;
  } catch { /* falls through to the error below */ }
  throw new HttpError(400, "Avatar URL must be an http(s) address.");
};

const Content = {
  async publishedTestimonials(service) {
    const services = service && service !== "general" ? [service, "general"] : ["general", "flight", "hotel", "taxi"];
    const [rows] = await pool.query(
      `SELECT ${TESTIMONIAL_COLUMNS} FROM testimonials
       WHERE is_published = 1 AND service IN (?)
       ORDER BY service = ? DESC, sort_order, id DESC LIMIT 12`,
      [services, service || "general"],
    );
    return rows;
  },

  async listTestimonials() {
    const [rows] = await pool.query(`SELECT ${TESTIMONIAL_COLUMNS} FROM testimonials ORDER BY sort_order, id DESC`);
    return rows;
  },

  async getTestimonial(id) {
    const [rows] = await pool.execute(`SELECT ${TESTIMONIAL_COLUMNS} FROM testimonials WHERE id = ?`, [id]);
    if (!rows.length) throw new HttpError(404, "Testimonial not found.");
    return rows[0];
  },

  async saveTestimonial(input, id = null) {
    const rating = Number(input.rating ?? 5);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, "Rating must be a whole number from 1 to 5.");
    const service = String(input.service || "general");
    if (!TESTIMONIAL_SERVICES.includes(service)) throw new HttpError(400, "Choose a valid service.");
    const sortOrder = Number(input.sortOrder ?? 0);
    if (!Number.isInteger(sortOrder) || Math.abs(sortOrder) > 100000) throw new HttpError(400, "Sort order must be a whole number.");
    const values = [
      text(input.authorName, 120, "Name", true),
      text(input.authorLocation, 120, "Location"),
      httpUrl(input.avatarUrl),
      rating,
      text(input.quote, 600, "Quote", true),
      service,
      input.published === false || input.published === 0 || input.published === "0" ? 0 : 1,
      sortOrder,
    ];
    if (id) {
      const [result] = await pool.execute(
        `UPDATE testimonials SET author_name=?, author_location=?, avatar_url=?, rating=?, quote=?, service=?, is_published=?, sort_order=? WHERE id=?`,
        [...values, id],
      );
      if (!result.affectedRows) throw new HttpError(404, "Testimonial not found.");
      return id;
    }
    const [result] = await pool.execute(
      `INSERT INTO testimonials (author_name, author_location, avatar_url, rating, quote, service, is_published, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      values,
    );
    return result.insertId;
  },

  async deleteTestimonial(id) {
    const [result] = await pool.execute("DELETE FROM testimonials WHERE id = ?", [id]);
    if (!result.affectedRows) throw new HttpError(404, "Testimonial not found.");
  },

  async subscribe(input) {
    const email = String(input.email ?? "").trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 190) throw new HttpError(400, "Enter a valid email address.");
    const source = String(input.source ?? "").trim().slice(0, 30) || null;
    // A repeat sign-up is answered the same way, so the form never reveals who is already subscribed.
    await pool.execute("INSERT IGNORE INTO newsletter_subscribers (email, source) VALUES (?, ?)", [email, source]);
  },

  async listSubscribers() {
    const [rows] = await pool.query("SELECT id, email, source, created_at AS createdAt FROM newsletter_subscribers ORDER BY id DESC LIMIT 1000");
    return rows;
  },

  async deleteSubscriber(id) {
    const [result] = await pool.execute("DELETE FROM newsletter_subscribers WHERE id = ?", [id]);
    if (!result.affectedRows) throw new HttpError(404, "Subscriber not found.");
  },
};

export default Content;
