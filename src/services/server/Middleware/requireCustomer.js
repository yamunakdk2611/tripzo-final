import { verifyAdminToken } from "../utils/adminToken.js";
import User from "../models/User.js";

/*
 * Customers, drivers and providers share one session cookie (the API receives it as a bearer token).
 * The role is always read from MySQL, never from the request, and suspended accounts are refused.
 */

const ROLE_LABELS = { customer: "Customer", driver: "Driver", provider: "Service provider" };
const ACCOUNT_ROLES = ["customer", "driver", "provider"];

async function readUser(req, res, next, { roles, optional }) {
  try {
    const header = req.get("Authorization") || "";
    if (!header && optional) return next();
    const match = /^Bearer\s+(.+)$/i.exec(header);
    if (!match) return res.status(401).json({ success: false, message: "Please sign in to continue." });
    const payload = verifyAdminToken(match[1]);
    const user = await User.findById(payload.sub);
    if (!user || user.accountStatus !== "active") {
      return res.status(401).json({ success: false, message: "This account is unavailable." });
    }
    if (!roles.includes(user.role)) {
      // Optional routes treat another kind of account (e.g. a driver browsing flights) as signed out.
      if (optional) return next();
      const needed = roles.map((role) => ROLE_LABELS[role]).filter(Boolean).join(" or ");
      return res.status(403).json({ success: false, message: `${needed || "A different"} account is required for this.` });
    }
    req.user = { id: Number(user.id), email: user.email, fullName: user.fullName, role: user.role, phone: user.phone };
    if (user.role === "customer") req.customer = { id: Number(user.id), email: user.email, fullName: user.fullName };
    return next();
  } catch (error) {
    const status = Number(error.status) || 401;
    return res.status(status).json({ success: false, message: status === 503 ? error.message : "Your session is invalid or expired. Please sign in again." });
  }
}

export function requireCustomer(req, res, next) { return readUser(req, res, next, { roles: ["customer"], optional: false }); }
export function optionalCustomer(req, res, next) { return readUser(req, res, next, { roles: ["customer"], optional: true }); }
export function requireDriver(req, res, next) { return readUser(req, res, next, { roles: ["driver"], optional: false }); }
export function requireProvider(req, res, next) { return readUser(req, res, next, { roles: ["provider"], optional: false }); }
/** Any signed-in customer, driver or provider (support tickets, notifications, profile). */
export function requireAccount(req, res, next) { return readUser(req, res, next, { roles: ACCOUNT_ROLES, optional: false }); }
export function optionalAccount(req, res, next) { return readUser(req, res, next, { roles: ACCOUNT_ROLES, optional: true }); }
export default requireCustomer;
