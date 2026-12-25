// CLI scripts cannot import src/lib/db.ts (TypeScript + server-only), so this mirrors its settings.
import mysql from "mysql2/promise";

// MySQL 8 sends its public key during login. That is safe to accept over loopback only; a remote database needs TLS.
const isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(process.env.DB_HOST || "localhost");

const pool = mysql.createPool({
  allowPublicKeyRetrieval: isLocalDatabase,
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "tripzo",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: ["DATE", "DATETIME"],
});

export default pool;
