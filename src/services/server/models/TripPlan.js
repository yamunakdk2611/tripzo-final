import { randomBytes } from "node:crypto";

import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import { addDays } from "../../../lib/format.js";
import { budgetTotal } from "../../../lib/planner.js";

const MAX_PLANS_PER_ACCOUNT = 50;
const PUBLIC_ID = /^[a-f0-9]{24}$/;
const NOT_FOUND = "Trip plan not found.";

const num = (value) => (value === null || value === undefined ? null : Number(value));
const json = (value) => (typeof value === "string" ? JSON.parse(value) : value);
const dateOnly = (value) => (value ? String(value).slice(0, 10) : null);
const validDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

function mapSummary(row) {
  return {
    id: row.public_id,
    title: row.title,
    origin: row.origin,
    destination: row.destination,
    startDate: dateOnly(row.start_date),
    endDate: dateOnly(row.end_date),
    days: Number(row.day_count),
    travelers: Number(row.travelers),
    budget: num(row.budget_amount),
    currency: row.currency,
    estimatedTotal: num(row.estimated_total),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPlan(row) {
  return {
    ...mapSummary(row),
    preferences: json(row.preferences),
    plan: json(row.itinerary),
    model: row.ai_model,
    generatedAt: row.generated_at,
  };
}

/** Columns derived from a validated plan; the totals are always recomputed here, never taken from the client. */
function planColumns({ title, startDate, plan, preferences }) {
  const days = plan.days.length;
  if (days < 1) throw new HttpError(400, "A plan needs at least one day.");
  plan.days.forEach((day, index) => {
    if (day.day !== index + 1) throw new HttpError(400, "Days must be numbered in order from day 1.");
  });
  const budget = Number(preferences?.budget);
  const travelers = Math.min(12, Math.max(1, Number(preferences?.travelers) || 1));
  const currency = /^[A-Z]{3}$/.test(String(preferences?.currency || "")) ? preferences.currency : "NPR";
  return {
    title,
    origin: plan.origin || String(preferences?.origin || "").slice(0, 100) || "—",
    destination: plan.destination || String(preferences?.destination || "").slice(0, 100) || "—",
    startDate,
    endDate: startDate ? addDays(startDate, days - 1) : null,
    days,
    travelers,
    budget: Number.isFinite(budget) && budget >= 0 ? budget : null,
    currency,
    estimatedTotal: budgetTotal(plan.budget),
    plan: { ...plan, title },
  };
}

const TripPlan = {
  async listForUser(userId) {
    const [rows] = await pool.execute(
      `SELECT public_id, title, origin, destination, start_date, end_date, day_count, travelers, budget_amount, currency,
              estimated_total, created_at, updated_at
       FROM trip_plans WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT ${MAX_PLANS_PER_ACCOUNT}`,
      [userId],
    );
    return rows.map(mapSummary);
  },

  /** A plan, only for its owner; anyone else gets the same "not found" as a plan that doesn't exist. */
  async getForUser(userId, publicId) {
    if (!PUBLIC_ID.test(String(publicId || ""))) throw new HttpError(404, NOT_FOUND);
    const [rows] = await pool.execute("SELECT * FROM trip_plans WHERE public_id = ? AND user_id = ? LIMIT 1", [publicId, userId]);
    if (!rows.length) throw new HttpError(404, NOT_FOUND);
    return mapPlan(rows[0]);
  },

  async create(userId, input) {
    const columns = planColumns(input);
    const publicId = randomBytes(12).toString("hex");
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      // Lock the owner's row so two saves at once can't both slip under the per-account limit.
      await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [userId]);
      const [[{ count }]] = await connection.execute("SELECT COUNT(*) AS count FROM trip_plans WHERE user_id = ?", [userId]);
      if (Number(count) >= MAX_PLANS_PER_ACCOUNT) {
        throw new HttpError(409, `You can keep up to ${MAX_PLANS_PER_ACCOUNT} trip plans. Delete one you no longer need first.`);
      }
      await connection.execute(
        `INSERT INTO trip_plans (public_id, user_id, title, origin, destination, start_date, end_date, day_count, travelers,
                                 budget_amount, currency, estimated_total, preferences, itinerary, ai_model, generated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          publicId, userId, columns.title, columns.origin, columns.destination, columns.startDate, columns.endDate, columns.days,
          columns.travelers, columns.budget, columns.currency, columns.estimatedTotal, JSON.stringify(input.preferences || {}),
          JSON.stringify(columns.plan), input.model || null, validDate(input.generatedAt),
        ],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    return this.getForUser(userId, publicId);
  },

  /** Saves the traveller's edits. Preferences, model and generation time stay as they were generated. */
  async update(userId, publicId, input) {
    const existing = await this.getForUser(userId, publicId);
    const columns = planColumns({ ...input, preferences: existing.preferences });
    await pool.execute(
      `UPDATE trip_plans SET title = ?, origin = ?, destination = ?, start_date = ?, end_date = ?, day_count = ?,
              estimated_total = ?, itinerary = ?
       WHERE public_id = ? AND user_id = ?`,
      [
        columns.title, columns.origin, columns.destination, columns.startDate, columns.endDate, columns.days,
        columns.estimatedTotal, JSON.stringify(columns.plan), publicId, userId,
      ],
    );
    return this.getForUser(userId, publicId);
  },

  async remove(userId, publicId) {
    if (!PUBLIC_ID.test(String(publicId || ""))) throw new HttpError(404, NOT_FOUND);
    const [result] = await pool.execute("DELETE FROM trip_plans WHERE public_id = ? AND user_id = ?", [publicId, userId]);
    if (!result.affectedRows) throw new HttpError(404, NOT_FOUND);
    return { deleted: true };
  },
};

export default TripPlan;
