import { randomBytes } from "node:crypto";

import pool from "../db.js";
import HttpError from "../utils/HttpError.js";
import Notification from "../models/Notification.js";
import { createRateLimiter } from "../utils/rateLimiter.js";
import { discardUpload, inspectUpload, readUpload, saveUpload } from "../utils/storage.js";
import { field, parse, routeId, z } from "../utils/validate.js";
import { serviceOfReference } from "./bookingLinks.js";
import { HIGH_PRIORITY_CATEGORIES, SUPPORT_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES, categoryLabel } from "../../../lib/support.js";

/*
 * Support tickets for customers, drivers and providers, answered by administrators. A ticket can point at one
 * of the requester's own bookings and carry up to three evidence files. Internal notes are never shown to the
 * requester. Every status change and assignment is kept in the ticket's message history.
 */

const TICKET_REFERENCE = /^SUP-[A-F0-9]{10}$/;
const MAX_FILES = 3;
const BOOKING_TABLES = { flight: "bookings", hotel: "hotel_reservations", taxi: "taxi_bookings", bus: "bus_bookings" };
const SUPPORT_AREA = "support";

const newTicketLimit = createRateLimiter({ limit: 10, windowMs: 60 * 60 * 1000, message: "You’ve opened a lot of tickets recently." });

const newReference = () => `SUP-${randomBytes(5).toString("hex").toUpperCase()}`;

const ticketLink = (role, reference) => (role === "driver" ? `/driver?ticket=${reference}` : role === "provider" ? `/provider?ticket=${reference}` : `/account?tab=support&ticket=${reference}`);

async function inTransaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/** Resolves a booking reference to a booking the requester is allowed to raise a ticket about, or a 404. */
async function linkedBooking(connection, user, referenceValue) {
  const reference = String(referenceValue || "").trim().toUpperCase();
  if (!reference) return null;
  const service = serviceOfReference(reference);
  if (!service) throw new HttpError(400, "Enter a booking reference exactly as it appears on your booking.");
  let rows = [];
  if (user.role === "customer") {
    [rows] = await connection.execute(`SELECT id FROM ${BOOKING_TABLES[service]} WHERE booking_reference = ? AND user_id = ? LIMIT 1`, [reference, user.id]);
  } else if (user.role === "driver" && service === "taxi") {
    [rows] = await connection.execute(
      `SELECT t.id FROM taxi_bookings t JOIN taxi_drivers d ON d.id = t.driver_id WHERE t.booking_reference = ? AND d.user_id = ? LIMIT 1`,
      [reference, user.id],
    );
  } else if (user.role === "provider" && service === "hotel") {
    [rows] = await connection.execute(
      `SELECT r.id FROM hotel_reservations r JOIN hotels h ON h.id = r.hotel_id JOIN service_providers sp ON sp.id = h.provider_id
       WHERE r.booking_reference = ? AND sp.user_id = ? LIMIT 1`,
      [reference, user.id],
    );
  } else if (user.role === "provider" && service === "bus") {
    [rows] = await connection.execute(
      `SELECT b.id FROM bus_bookings b JOIN bus_schedules s ON s.id = b.schedule_id JOIN buses bu ON bu.id = s.bus_id
       JOIN bus_operators o ON o.id = bu.operator_id JOIN service_providers sp ON sp.id = o.provider_id
       WHERE b.booking_reference = ? AND sp.user_id = ? LIMIT 1`,
      [reference, user.id],
    );
  }
  if (!rows.length) throw new HttpError(404, "We couldn’t find that booking in your account.");
  return { bookingType: service, bookingId: Number(rows[0].id), bookingReference: reference };
}

/** Writes the uploaded evidence files and records them. Files already written are removed if anything fails. */
async function attachFiles(connection, ticketId, messageId, userId, files) {
  const written = [];
  try {
    for (const file of files) {
      const saved = await saveUpload(SUPPORT_AREA, file);
      written.push(saved.storedName);
      await connection.execute(
        `INSERT INTO support_attachments (ticket_id, message_id, uploaded_by, original_name, stored_name, mime_type, size_bytes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [ticketId, messageId, userId, saved.originalName, saved.storedName, saved.mimeType, saved.sizeBytes],
      );
    }
  } catch (error) {
    await Promise.all(written.map((name) => discardUpload(SUPPORT_AREA, name)));
    throw error;
  }
  return written;
}

function checkFiles(files = []) {
  const list = (files || []).filter((file) => file?.buffer?.length);
  if (list.length > MAX_FILES) throw new HttpError(400, `Attach at most ${MAX_FILES} files.`);
  list.forEach(inspectUpload);
  return list;
}

async function addMessage(connection, ticketId, { userId, role, type = "message", body }) {
  const [result] = await connection.execute(
    "INSERT INTO support_messages (ticket_id, author_user_id, author_role, message_type, body) VALUES (?, ?, ?, ?, ?)",
    [ticketId, userId, role, type, String(body).slice(0, 4000)],
  );
  return result.insertId;
}

/* ---------- Requesters (customers, drivers, providers) ---------- */

const ticketSchema = (role) =>
  z.object({
    category: z.enum(Object.keys(SUPPORT_CATEGORIES[role]), { error: "Choose what the problem is about." }),
    subject: field.text("a short subject", 5, 180),
    message: field.text("a description of the problem", 10, 4000),
    bookingReference: field.optionalText("The booking reference", 40),
  });

export async function createTicket(user, input, files = []) {
  if (!SUPPORT_CATEGORIES[user.role]) throw new HttpError(403, "Support tickets are for customers, drivers and providers.");
  const data = parse(ticketSchema(user.role), input);
  const evidence = checkFiles(files);
  newTicketLimit(`ticket:${user.id}`);
  const reference = newReference();
  let written = [];
  try {
    await inTransaction(async (connection) => {
      const booking = await linkedBooking(connection, user, data.bookingReference);
      const [result] = await connection.execute(
        `INSERT INTO support_tickets (ticket_reference, user_id, requester_role, category, subject, booking_type, booking_id, booking_reference, priority)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          reference, user.id, user.role, data.category, data.subject, booking?.bookingType ?? null, booking?.bookingId ?? null,
          booking?.bookingReference ?? null, HIGH_PRIORITY_CATEGORIES.has(data.category) ? "high" : "normal",
        ],
      );
      const messageId = await addMessage(connection, result.insertId, { userId: user.id, role: user.role, body: data.message });
      written = await attachFiles(connection, result.insertId, messageId, user.id, evidence);
    });
  } catch (error) {
    await Promise.all(written.map((name) => discardUpload(SUPPORT_AREA, name)));
    throw error;
  }
  return ticketForUser(user.id, reference);
}

/** A ticket raised by the system on a user's behalf (e.g. a driver's no-show report), inside the caller's transaction. */
export async function openSystemTicket(connection, { userId, requesterRole, category, subject, bookingType, bookingId, bookingReference, body }) {
  const reference = newReference();
  const [result] = await connection.execute(
    `INSERT INTO support_tickets (ticket_reference, user_id, requester_role, category, subject, booking_type, booking_id, booking_reference, priority)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'normal')`,
    [reference, userId, requesterRole, category, subject.slice(0, 180), bookingType ?? null, bookingId ?? null, bookingReference ?? null],
  );
  await addMessage(connection, result.insertId, { userId, role: requesterRole, body });
  return reference;
}

const TICKET_COLUMNS = `t.id, t.ticket_reference AS reference, t.requester_role AS requesterRole, t.category, t.subject,
  t.booking_type AS bookingType, t.booking_reference AS bookingReference, t.status, t.priority, t.resolution,
  t.resolved_at AS resolvedAt, t.created_at AS createdAt, t.updated_at AS updatedAt`;

const mapTicket = (row) => ({ ...row, id: Number(row.id), categoryLabel: categoryLabel(row.category), statusLabel: TICKET_STATUSES[row.status] || row.status });

export async function listTicketsForUser(userId) {
  const [rows] = await pool.execute(
    `SELECT ${TICKET_COLUMNS}, (SELECT COUNT(*) FROM support_messages m WHERE m.ticket_id = t.id AND m.message_type <> 'internal_note') AS messages
     FROM support_tickets t WHERE t.user_id = ? ORDER BY t.updated_at DESC LIMIT 200`,
    [userId],
  );
  return rows.map((row) => ({ ...mapTicket(row), messages: Number(row.messages) }));
}

async function ticketMessages(ticketId, { includeInternal }) {
  const [[messages], [attachments]] = await Promise.all([
    pool.execute(
      `SELECT m.id, m.author_role AS authorRole, m.message_type AS type, m.body, m.created_at AS createdAt,
              CASE WHEN m.author_role = 'admin' THEN 'Tripzo support' ELSE u.full_name END AS authorName
       FROM support_messages m LEFT JOIN users u ON u.id = m.author_user_id
       WHERE m.ticket_id = ? ${includeInternal ? "" : "AND m.message_type <> 'internal_note'"} ORDER BY m.id`,
      [ticketId],
    ),
    pool.execute(
      `SELECT id, message_id AS messageId, original_name AS name, mime_type AS mimeType, size_bytes AS sizeBytes
       FROM support_attachments WHERE ticket_id = ? ORDER BY id`,
      [ticketId],
    ),
  ]);
  const byMessage = new Map();
  for (const file of attachments) {
    const key = Number(file.messageId);
    if (!byMessage.has(key)) byMessage.set(key, []);
    byMessage.get(key).push({ id: Number(file.id), name: file.name, mimeType: file.mimeType, sizeBytes: Number(file.sizeBytes) });
  }
  return messages.map((message) => ({ ...message, id: Number(message.id), attachments: byMessage.get(Number(message.id)) || [] }));
}

function ticketReference(value) {
  const reference = String(value || "").trim().toUpperCase();
  if (!TICKET_REFERENCE.test(reference)) throw new HttpError(404, "Ticket not found.");
  return reference;
}

export async function ticketForUser(userId, referenceValue) {
  const [rows] = await pool.execute(`SELECT ${TICKET_COLUMNS} FROM support_tickets t WHERE t.ticket_reference = ? AND t.user_id = ? LIMIT 1`, [
    ticketReference(referenceValue),
    userId,
  ]);
  if (!rows.length) throw new HttpError(404, "Ticket not found.");
  const ticket = mapTicket(rows[0]);
  return { ...ticket, messages: await ticketMessages(ticket.id, { includeInternal: false }) };
}

const replySchema = z.object({ message: field.text("your message", 2, 4000) });

export async function replyAsUser(user, referenceValue, input, files = []) {
  const data = parse(replySchema, input);
  const evidence = checkFiles(files);
  const reference = ticketReference(referenceValue);
  let written = [];
  try {
    await inTransaction(async (connection) => {
      const [rows] = await connection.execute("SELECT id, status FROM support_tickets WHERE ticket_reference = ? AND user_id = ? FOR UPDATE", [reference, user.id]);
      if (!rows.length) throw new HttpError(404, "Ticket not found.");
      if (rows[0].status === "closed") throw new HttpError(409, "This ticket is closed. Open a new ticket if you still need help.");
      const messageId = await addMessage(connection, rows[0].id, { userId: user.id, role: user.role, body: data.message });
      written = await attachFiles(connection, rows[0].id, messageId, user.id, evidence);
      // A reply re-opens a ticket that was waiting for the requester or had been marked resolved.
      if (["awaiting_user", "resolved"].includes(rows[0].status)) {
        await connection.execute("UPDATE support_tickets SET status = 'open', resolved_at = NULL WHERE id = ?", [rows[0].id]);
      } else {
        await connection.execute("UPDATE support_tickets SET updated_at = NOW() WHERE id = ?", [rows[0].id]);
      }
    });
  } catch (error) {
    await Promise.all(written.map((name) => discardUpload(SUPPORT_AREA, name)));
    throw error;
  }
  return ticketForUser(user.id, reference);
}

export async function closeTicketAsUser(user, referenceValue) {
  const reference = ticketReference(referenceValue);
  await inTransaction(async (connection) => {
    const [rows] = await connection.execute("SELECT id, status FROM support_tickets WHERE ticket_reference = ? AND user_id = ? FOR UPDATE", [reference, user.id]);
    if (!rows.length) throw new HttpError(404, "Ticket not found.");
    if (rows[0].status === "closed") return;
    await connection.execute("UPDATE support_tickets SET status = 'closed', resolved_at = COALESCE(resolved_at, NOW()) WHERE id = ?", [rows[0].id]);
    await addMessage(connection, rows[0].id, { userId: user.id, role: user.role, type: "status_change", body: "Closed by the requester." });
  });
  return ticketForUser(user.id, reference);
}

/** An evidence file, for the requester who owns the ticket (or any administrator when userId is null). */
export async function attachmentFile(attachmentIdValue, userId = null) {
  const id = routeId(attachmentIdValue, "File not found.");
  const [rows] = await pool.execute(
    `SELECT a.original_name AS name, a.stored_name AS storedName, a.mime_type AS mimeType, t.user_id AS ownerId
     FROM support_attachments a JOIN support_tickets t ON t.id = a.ticket_id WHERE a.id = ? LIMIT 1`,
    [id],
  );
  const file = rows[0];
  if (!file || (userId !== null && Number(file.ownerId) !== userId)) throw new HttpError(404, "File not found.");
  return { buffer: await readUpload(SUPPORT_AREA, file.storedName), contentType: file.mimeType, fileName: file.name };
}

/* ---------- Administrators ---------- */

export async function adminTickets({ status = "", category = "", role = "", search = "", assigned = "" } = {}, adminId) {
  const conditions = [];
  const params = [];
  if (status === "active") conditions.push("t.status IN ('open','in_progress','awaiting_user')");
  else if (TICKET_STATUSES[status]) {
    conditions.push("t.status = ?");
    params.push(status);
  }
  if (category) {
    conditions.push("t.category = ?");
    params.push(String(category).slice(0, 40));
  }
  if (["customer", "driver", "provider"].includes(role)) {
    conditions.push("t.requester_role = ?");
    params.push(role);
  }
  if (assigned === "me") {
    conditions.push("t.assigned_admin_id = ?");
    params.push(adminId);
  } else if (assigned === "none") {
    conditions.push("t.assigned_admin_id IS NULL");
  }
  const term = String(search || "").trim().slice(0, 80);
  if (term) {
    conditions.push("(t.ticket_reference LIKE ? OR t.booking_reference LIKE ? OR t.subject LIKE ? OR u.email LIKE ? OR u.full_name LIKE ?)");
    params.push(...Array(5).fill(`%${term}%`));
  }
  const [rows] = await pool.execute(
    `SELECT ${TICKET_COLUMNS}, u.full_name AS requesterName, u.email AS requesterEmail, a.full_name AS assignedTo,
            (SELECT m.author_role FROM support_messages m WHERE m.ticket_id = t.id AND m.message_type = 'message' ORDER BY m.id DESC LIMIT 1) AS lastAuthor
     FROM support_tickets t JOIN users u ON u.id = t.user_id LEFT JOIN users a ON a.id = t.assigned_admin_id
     ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
     ORDER BY FIELD(t.priority, 'urgent', 'high', 'normal', 'low'), t.updated_at DESC LIMIT 500`,
    params,
  );
  return rows.map((row) => ({ ...mapTicket(row), needsReply: row.lastAuthor !== null && row.lastAuthor !== "admin" && !["resolved", "closed"].includes(row.status) }));
}

export async function adminTicket(idValue) {
  const id = routeId(idValue, "Ticket not found.");
  const [rows] = await pool.execute(
    `SELECT ${TICKET_COLUMNS}, t.booking_id AS bookingId, t.assigned_admin_id AS assignedAdminId, u.id AS requesterId,
            u.full_name AS requesterName, u.email AS requesterEmail, u.phone AS requesterPhone, a.full_name AS assignedTo
     FROM support_tickets t JOIN users u ON u.id = t.user_id LEFT JOIN users a ON a.id = t.assigned_admin_id WHERE t.id = ? LIMIT 1`,
    [id],
  );
  if (!rows.length) throw new HttpError(404, "Ticket not found.");
  const [admins] = await pool.execute("SELECT id, full_name AS fullName FROM users WHERE role = 'admin' AND account_status = 'active' ORDER BY full_name");
  return {
    ...mapTicket(rows[0]),
    assignedAdminId: rows[0].assignedAdminId === null ? null : Number(rows[0].assignedAdminId),
    messages: await ticketMessages(id, { includeInternal: true }),
    admins: admins.map((admin) => ({ id: Number(admin.id), fullName: admin.fullName })),
  };
}

const adminUpdateSchema = z.object({
  message: field.optionalText("The message", 4000),
  internal: z.boolean().optional().default(false),
  status: z.enum(Object.keys(TICKET_STATUSES)).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  assignedAdminId: z.union([z.literal("me"), z.literal("none"), z.coerce.number().int().positive()]).optional(),
  resolution: field.optionalText("The resolution", 1000),
});

/** Reply, add an internal note, change status/priority or reassign, as one recorded step. */
export async function adminUpdateTicket(adminId, idValue, input) {
  const id = routeId(idValue, "Ticket not found.");
  const data = parse(adminUpdateSchema, input);
  if (!data.message && !data.status && !data.priority && data.assignedAdminId === undefined) {
    throw new HttpError(400, "Write a reply or note, or change the status, priority or assignee.");
  }
  if (["resolved", "closed"].includes(data.status) && !data.resolution && !data.message) {
    throw new HttpError(400, "Explain the resolution so the requester knows what was done.");
  }
  await inTransaction(async (connection) => {
    const [rows] = await connection.execute(
      "SELECT id, ticket_reference AS reference, user_id AS userId, requester_role AS role, status, assigned_admin_id AS assignedAdminId FROM support_tickets WHERE id = ? FOR UPDATE",
      [id],
    );
    const ticket = rows[0];
    if (!ticket) throw new HttpError(404, "Ticket not found.");

    if (data.message) {
      await addMessage(connection, id, { userId: adminId, role: "admin", type: data.internal ? "internal_note" : "message", body: data.message });
    }
    if (data.assignedAdminId !== undefined) {
      const target = data.assignedAdminId === "me" ? adminId : data.assignedAdminId === "none" ? null : data.assignedAdminId;
      if (target !== null) {
        const [admins] = await connection.execute("SELECT full_name AS fullName FROM users WHERE id = ? AND role = 'admin' AND account_status = 'active'", [target]);
        if (!admins.length) throw new HttpError(400, "Choose an active administrator.");
        await addMessage(connection, id, { userId: adminId, role: "admin", type: "assignment", body: `Assigned to ${admins[0].fullName}` });
      } else {
        await addMessage(connection, id, { userId: adminId, role: "admin", type: "assignment", body: "Unassigned" });
      }
      await connection.execute("UPDATE support_tickets SET assigned_admin_id = ? WHERE id = ?", [target, id]);
    }
    if (data.priority) await connection.execute("UPDATE support_tickets SET priority = ? WHERE id = ?", [data.priority, id]);

    let status = data.status;
    // A public reply to a new ticket moves it to "in progress" unless the admin chose a status.
    if (!status && data.message && !data.internal && ticket.status === "open") status = "in_progress";
    if (status && status !== ticket.status) {
      const finished = ["resolved", "closed"].includes(status);
      await connection.execute(
        `UPDATE support_tickets SET status = ?, resolved_at = ${finished ? "COALESCE(resolved_at, NOW())" : "NULL"}${finished ? ", resolution = COALESCE(?, resolution)" : ""} WHERE id = ?`,
        finished ? [status, data.resolution || data.message, id] : [status, id],
      );
      await addMessage(connection, id, { userId: adminId, role: "admin", type: "status_change", body: `Status changed to ${TICKET_STATUSES[status]}` });
    } else {
      await connection.execute("UPDATE support_tickets SET updated_at = NOW() WHERE id = ?", [id]);
    }

    if ((data.message && !data.internal) || (status && status !== ticket.status)) {
      await Notification.create(connection, {
        userId: Number(ticket.userId),
        category: "support",
        title: status === "resolved" ? `Ticket ${ticket.reference} resolved` : `Update on ticket ${ticket.reference}`,
        body: data.message && !data.internal ? data.message.slice(0, 300) : `Status: ${TICKET_STATUSES[status]}`,
        link: ticketLink(ticket.role, ticket.reference),
      });
    }
  });
  return adminTicket(id);
}

