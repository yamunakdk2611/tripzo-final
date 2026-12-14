import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import { DEFAULT_PRICING, PRICED_SERVICES, PRICING_LIMITS } from "../../../lib/pricing.js";
import { OPERATIONS_SETTINGS } from "../../../lib/operations.js";

const keyFor = (service, field) => `pricing.${service}.${field}`;

const Settings = {
  /** Pricing rates for every service, with defaults filled in for anything an admin hasn't set. */
  async pricing(connection = pool) {
    const [rows] = await connection.execute(
      "SELECT setting_key AS settingKey, setting_value AS settingValue FROM app_settings WHERE setting_key LIKE 'pricing.%'",
    );
    const stored = new Map(rows.map((row) => [row.settingKey, row.settingValue]));
    return Object.fromEntries(
      PRICED_SERVICES.map((service) => [
        service,
        Object.fromEntries(
          Object.entries(DEFAULT_PRICING[service]).map(([field, fallback]) => {
            const value = Number(stored.get(keyFor(service, field)));
            return [field, stored.has(keyFor(service, field)) && Number.isFinite(value) ? value : fallback];
          }),
        ),
      ]),
    );
  },

  async servicePricing(service, connection = pool) {
    return (await this.pricing(connection))[service];
  },

  /** Dispatch and cancellation rules, e.g. { "taxi.offerSeconds": 45 }. Unset keys use their defaults. */
  async operations(connection = pool) {
    const [rows] = await connection.execute(
      "SELECT setting_key AS settingKey, setting_value AS settingValue FROM app_settings WHERE setting_key LIKE 'ops.%'",
    );
    const stored = new Map(rows.map((row) => [row.settingKey.slice(4), Number(row.settingValue)]));
    return Object.fromEntries(
      OPERATIONS_SETTINGS.map(({ key, defaultValue }) => [key, Number.isFinite(stored.get(key)) ? stored.get(key) : defaultValue]),
    );
  },

  async saveOperations(input = {}) {
    const updates = [];
    for (const { key, label, min, max } of OPERATIONS_SETTINGS) {
      const raw = input[key];
      if (raw === undefined || raw === null || raw === "") continue;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < min || value > max) throw new HttpError(400, `${label} must be between ${min} and ${max}.`);
      updates.push([`ops.${key}`, String(Math.round(value * 100) / 100)]);
    }
    for (const [key, value] of updates) {
      await pool.execute(
        "INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [key, value],
      );
    }
    return this.operations();
  },

  async savePricing(input) {
    const updates = [];
    for (const service of PRICED_SERVICES) {
      for (const field of Object.keys(DEFAULT_PRICING[service])) {
        const raw = input?.[service]?.[field];
        if (raw === undefined || raw === null || raw === "") continue;
        const value = Number(raw);
        const { min, max } = PRICING_LIMITS[field];
        if (!Number.isFinite(value) || value < min || value > max) {
          throw new HttpError(400, `${service} ${field} must be between ${min} and ${max}.`);
        }
        updates.push([keyFor(service, field), String(Math.round(value * 100) / 100)]);
      }
    }
    for (const [key, value] of updates) {
      await pool.execute(
        "INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [key, value],
      );
    }
    return this.pricing();
  },
};

export default Settings;
