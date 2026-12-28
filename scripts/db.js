// CLI scripts cannot import src/lib/db.ts (TypeScript + server-only), so this mirrors its settings.
import mysql from "mysql2/promise";

const getRequiredDatabaseSetting = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const host = getRequiredDatabaseSetting("DB_HOST");
const port = Number(getRequiredDatabaseSetting("DB_PORT"));
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("DB_PORT must be an integer between 1 and 65535.");
}

const sslEnabled = process.env.DB_SSL?.toLowerCase() === "true";
const isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(host);
const password = process.env.DB_PASSWORD;
if (password === undefined) throw new Error("Missing required environment variable: DB_PASSWORD");
if (!isLocalDatabase && !sslEnabled) {
  throw new Error("DB_SSL=true is required for remote database connections.");
}
if (!isLocalDatabase && !password) {
  throw new Error("DB_PASSWORD is required for remote database connections.");
}

const pool = mysql.createPool({
  allowPublicKeyRetrieval: isLocalDatabase,
  host,
  port,
  user: getRequiredDatabaseSetting("DB_USER"),
  password,
  database: getRequiredDatabaseSetting("DB_NAME"),
  ssl: sslEnabled ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: ["DATE", "DATETIME"],
});

export default pool;
