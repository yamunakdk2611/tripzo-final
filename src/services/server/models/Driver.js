import pool from "../db.js";

const num = (value) => (value === null || value === undefined ? null : Number(value));

const DRIVER_COLUMNS = `d.id, d.user_id AS userId, d.full_name AS fullName, d.phone, d.license_number AS licenseNumber,
  d.license_expiry AS licenseExpiry, d.vehicle_type_id AS vehicleTypeId, v.name AS vehicleType, d.vehicle_number AS vehicleNumber,
  d.vehicle_model AS vehicleModel, d.vehicle_color AS vehicleColor, d.status, d.approval_status AS approvalStatus,
  d.availability, d.current_lat AS currentLat, d.current_lng AS currentLng, d.location_updated_at AS locationUpdatedAt,
  TIMESTAMPDIFF(SECOND, d.location_updated_at, NOW()) AS locationAgeSeconds, d.current_booking_id AS currentBookingId,
  d.review_note AS reviewNote, d.reviewed_at AS reviewedAt, d.created_at AS createdAt,
  u.email, u.account_status AS accountStatus`;

function mapDriver(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    userId: num(row.userId),
    fullName: row.fullName,
    phone: row.phone,
    email: row.email || null,
    accountStatus: row.accountStatus || null,
    licenseNumber: row.licenseNumber,
    licenseExpiry: row.licenseExpiry,
    vehicleTypeId: num(row.vehicleTypeId),
    vehicleType: row.vehicleType,
    vehicleNumber: row.vehicleNumber,
    vehicleModel: row.vehicleModel,
    vehicleColor: row.vehicleColor,
    status: row.status,
    approvalStatus: row.approvalStatus,
    availability: row.availability,
    location:
      row.currentLat === null || row.currentLat === undefined
        ? null
        : { lat: Number(row.currentLat), lng: Number(row.currentLng), updatedAt: row.locationUpdatedAt, ageSeconds: num(row.locationAgeSeconds) },
    currentBookingId: num(row.currentBookingId),
    reviewNote: row.reviewNote,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
  };
}

const DOCUMENT_COLUMNS = `id, driver_id AS driverId, document_type AS documentType, original_name AS originalName, stored_name AS storedName,
  mime_type AS mimeType, size_bytes AS sizeBytes, review_status AS reviewStatus, review_note AS reviewNote,
  uploaded_at AS uploadedAt, reviewed_at AS reviewedAt`;

const mapDocument = (row) => ({ ...row, id: Number(row.id), driverId: Number(row.driverId), sizeBytes: Number(row.sizeBytes) });

const FROM = `FROM taxi_drivers d LEFT JOIN taxi_vehicle_types v ON v.id = d.vehicle_type_id LEFT JOIN users u ON u.id = d.user_id`;

const Driver = {
  async byUserId(userId, connection = pool) {
    const [rows] = await connection.execute(`SELECT ${DRIVER_COLUMNS} ${FROM} WHERE d.user_id = ? LIMIT 1`, [userId]);
    return mapDriver(rows[0]);
  },

  async byId(id, connection = pool) {
    const [rows] = await connection.execute(`SELECT ${DRIVER_COLUMNS} ${FROM} WHERE d.id = ? LIMIT 1`, [id]);
    return mapDriver(rows[0]);
  },

  async create(connection, { userId, fullName, phone, licenseNumber, licenseExpiry, vehicleTypeId, vehicleNumber, vehicleModel, vehicleColor }) {
    const [result] = await connection.execute(
      `INSERT INTO taxi_drivers (user_id, full_name, phone, license_number, license_expiry, vehicle_type_id, vehicle_number,
                                 vehicle_model, vehicle_color, status, approval_status, availability)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 'pending', 'offline')`,
      [userId, fullName, phone, licenseNumber, licenseExpiry, vehicleTypeId, vehicleNumber, vehicleModel, vehicleColor],
    );
    return result.insertId;
  },

  async documents(driverId) {
    const [rows] = await pool.execute(`SELECT ${DOCUMENT_COLUMNS} FROM driver_documents WHERE driver_id = ? ORDER BY id DESC`, [driverId]);
    return rows.map(mapDocument);
  },

  async document(id) {
    const [rows] = await pool.execute(`SELECT ${DOCUMENT_COLUMNS} FROM driver_documents WHERE id = ? LIMIT 1`, [id]);
    return rows[0] ? mapDocument(rows[0]) : null;
  },

  async addDocument(driverId, { documentType, originalName, storedName, mimeType, sizeBytes }) {
    const [result] = await pool.execute(
      `INSERT INTO driver_documents (driver_id, document_type, original_name, stored_name, mime_type, size_bytes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [driverId, documentType, originalName, storedName, mimeType, sizeBytes],
    );
    return result.insertId;
  },

  /** Completed trips, earnings and rating for the driver's dashboard. */
  async stats(driverId) {
    const [[totals]] = await pool.execute(
      `SELECT COUNT(*) AS trips, COALESCE(SUM(fare), 0) AS fares, COALESCE(SUM(platform_fee), 0) AS fees,
              COALESCE(SUM(driver_earning), 0) AS earnings,
              COALESCE(SUM(CASE WHEN DATE(completed_at) = CURDATE() THEN 1 ELSE 0 END), 0) AS tripsToday,
              COALESCE(SUM(CASE WHEN DATE(completed_at) = CURDATE() THEN driver_earning ELSE 0 END), 0) AS earningsToday,
              COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN fare ELSE 0 END), 0) AS cashCollected
       FROM taxi_bookings WHERE driver_id = ? AND status = 'COMPLETED'`,
      [driverId],
    );
    const [[rating]] = await pool.execute(
      "SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS count FROM service_ratings WHERE driver_id = ?",
      [driverId],
    );
    const [[offers]] = await pool.execute(
      `SELECT COUNT(*) AS total, COALESCE(SUM(offer_status = 'accepted'), 0) AS accepted FROM taxi_ride_offers WHERE driver_id = ?`,
      [driverId],
    );
    return {
      trips: Number(totals.trips),
      fares: Number(totals.fares),
      platformFees: Number(totals.fees),
      earnings: Number(totals.earnings),
      tripsToday: Number(totals.tripsToday),
      earningsToday: Number(totals.earningsToday),
      cashCollected: Number(totals.cashCollected),
      rating: num(rating.average),
      ratingCount: Number(rating.count),
      offers: Number(offers.total),
      acceptanceRate: Number(offers.total) ? Math.round((Number(offers.accepted) / Number(offers.total)) * 100) : null,
    };
  },

  async adminList() {
    const [rows] = await pool.execute(
      `SELECT ${DRIVER_COLUMNS},
              (SELECT COUNT(*) FROM driver_documents dd WHERE dd.driver_id = d.id) AS documentCount,
              (SELECT COUNT(*) FROM taxi_bookings t WHERE t.driver_id = d.id AND t.status = 'COMPLETED') AS completedTrips,
              (SELECT ROUND(AVG(sr.rating), 1) FROM service_ratings sr WHERE sr.driver_id = d.id) AS rating
       ${FROM}
       ORDER BY d.approval_status = 'pending' DESC, d.created_at DESC LIMIT 1000`,
    );
    return rows.map((row) => ({
      ...mapDriver(row),
      documentCount: Number(row.documentCount),
      completedTrips: Number(row.completedTrips),
      rating: num(row.rating),
    }));
  },
};

export default Driver;
