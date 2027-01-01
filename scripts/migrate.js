import { readFile } from "node:fs/promises";
import pool from "./db.js";

const CORE_SCHEMA = new URL("../migrations/003_core_schema.sql", import.meta.url);
const SITE_CONTENT = new URL("../migrations/004_site_content.sql", import.meta.url);
const BOOKING_PLATFORM = new URL("../migrations/005_booking_platform.sql", import.meta.url);
const BUS_DETAILS = new URL("../migrations/006_bus_details.sql", import.meta.url);
const DESTINATIONS = new URL("../migrations/007_destinations.sql", import.meta.url);
const TRIP_PLANS = new URL("../migrations/009_trip_plans.sql", import.meta.url);
const OPERATIONS = new URL("../migrations/010_operations.sql", import.meta.url);
const PAGE_BANNERS = new URL("../migrations/011_page_banners.sql", import.meta.url);
const PAGE_BANNER_STARTERS = new URL("../migrations/012_page_banner_starters.sql", import.meta.url);

// Tables created by an older, incompatible Tripzo schema, keyed by a column the app requires.
const LEGACY_LAYOUT_CHECKS = [
  ["users", "full_name"],
  ["hotels", "city"],
  ["hotel_rooms", "room_name"],
  ["hotel_reservations", "guest_name"],
  ["taxi_routes", "pickup_location"],
  ["taxi_bookings", "route_id"],
];

async function columnExists(tableName, columnName) {
  const [rows] = await pool.execute(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = ?
       AND column_name = ?
     LIMIT 1`,
    [tableName, columnName],
  );

  return rows.length > 0;
}

async function indexExists(tableName, indexName) {
  const [rows] = await pool.execute(
    `SELECT 1
     FROM information_schema.statistics
     WHERE table_schema = DATABASE()
       AND table_name = ?
       AND index_name = ?
     LIMIT 1`,
    [tableName, indexName],
  );

  return rows.length > 0;
}

async function constraintExists(tableName, constraintName) {
  const [rows] = await pool.execute(
    `SELECT 1
     FROM information_schema.table_constraints
     WHERE constraint_schema = DATABASE()
       AND table_name = ?
       AND constraint_name = ?
     LIMIT 1`,
    [tableName, constraintName],
  );

  return rows.length > 0;
}

async function tableExists(tableName) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name = ? LIMIT 1`, [tableName],
  );
  return rows.length > 0;
}

async function addColumn(tableName, columnName, definition) {
  if (!(await columnExists(tableName, columnName))) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definition}`);
    console.log(`Added ${tableName}.${columnName}`);
  }
}

function toSlugValue(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function populateExistingSlugs(tableName, labelColumn, modelName) {
  const [rows] = await pool.execute(`SELECT id, ${labelColumn} AS label FROM ${tableName} WHERE slug IS NULL OR slug = '' ORDER BY id`);
  for (const row of rows) {
    const baseSlug = toSlugValue(row.label) || modelName;
    const [existing] = await pool.execute(`SELECT slug FROM ${tableName} WHERE (slug = ? OR slug LIKE ?) AND id != ? LIMIT 20`, [baseSlug, `${baseSlug}-%`, row.id]);
    let slug = baseSlug;
    if (existing.some((item) => item.slug === slug)) {
      let suffix = 2;
      while (existing.some((item) => item.slug === `${baseSlug}-${suffix}`)) {
        suffix += 1;
      }
      slug = `${baseSlug}-${suffix}`;
    }
    await pool.execute(`UPDATE ${tableName} SET slug = ? WHERE id = ?`, [slug, row.id]);
  }
}

/** Renames empty tables that use an older layout to legacy_<name> so the current schema can be created. */
async function archiveLegacyTables() {
  const legacy = [];
  for (const [table, requiredColumn] of LEGACY_LAYOUT_CHECKS) {
    if ((await tableExists(table)) && !(await columnExists(table, requiredColumn))) legacy.push(table);
  }
  if (!legacy.length) return;

  for (const table of legacy) {
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM \`${table}\``);
    if (Number(total) > 0) {
      throw new Error(`Table ${table} uses an older layout and holds ${total} rows. Back it up and convert it manually; nothing was changed.`);
    }
    if (await tableExists(`legacy_${table}`)) {
      throw new Error(`Both ${table} (older layout) and legacy_${table} exist. Resolve this manually; nothing was changed.`);
    }
  }

  // Foreign key names are unique per database, and the current schema reuses some of them.
  for (const table of legacy) {
    const [foreignKeys] = await pool.execute(
      `SELECT constraint_name AS name FROM information_schema.table_constraints
       WHERE constraint_schema = DATABASE() AND table_name = ? AND constraint_type = 'FOREIGN KEY'`,
      [table],
    );
    for (const { name } of foreignKeys) {
      await pool.query(`ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${name}\``);
    }
  }
  await pool.query(`RENAME TABLE ${legacy.map((table) => `\`${table}\` TO \`legacy_${table}\``).join(", ")}`);
  console.log(`Archived empty tables with an older layout: ${legacy.map((table) => `legacy_${table}`).join(", ")}`);
}

async function runSqlFile(file) {
  const sql = (await readFile(file, "utf8"))
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  for (const statement of sql.split(/;\s*(?:\n|$)/).map((part) => part.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
}

async function extendEnum(table, column, requiredValue, definition) {
  const [rows] = await pool.execute(
    `SELECT column_type AS type FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [table, column],
  );
  const columnType = rows[0]?.type ?? rows[0]?.TYPE ?? Object.values(rows[0] || {})[0];
  if (rows.length && !String(columnType || "").includes(`'${requiredValue}'`)) {
    await pool.query(`ALTER TABLE \`${table}\` MODIFY \`${column}\` ${definition}`);
    console.log(`Extended ${table}.${column}`);
  }
}

/** 005: new nullable/defaulted columns on existing tables. Existing rows keep their values. */
async function addBookingPlatformColumns() {
  await addColumn("flight_schedules", "aircraft", "VARCHAR(80) NULL");
  await addColumn("flight_schedules", "baggage_kg", "SMALLINT UNSIGNED NULL");
  await addColumn("flight_schedules", "cabin_baggage_kg", "SMALLINT UNSIGNED NULL");
  await addColumn("flight_schedules", "seat_capacity", "SMALLINT UNSIGNED NULL");
  await addColumn("flight_schedules", "seat_rows", "TINYINT UNSIGNED NULL");
  await addColumn("flight_schedules", "seat_columns", "VARCHAR(12) NULL");
  await addColumn("fares", "cabin_class", "ENUM('economy','premium_economy','business','first') NOT NULL DEFAULT 'economy'");
  await addColumn("fares", "refundable", "TINYINT(1) NOT NULL DEFAULT 0");

  await addColumn("bookings", "user_id", "BIGINT UNSIGNED NULL");
  await addColumn("bookings", "trip_type", "ENUM('one_way','round_trip') NOT NULL DEFAULT 'one_way'");
  await addColumn("bookings", "cabin_class", "VARCHAR(20) NOT NULL DEFAULT 'economy'");
  await addColumn("bookings", "return_schedule_id", "BIGINT UNSIGNED NULL");
  await addColumn("bookings", "return_fare_id", "BIGINT UNSIGNED NULL");
  await addColumn("bookings", "return_date", "DATE NULL");
  await addColumn("bookings", "contact_email", "VARCHAR(254) NULL");
  await addColumn("bookings", "contact_phone", "VARCHAR(30) NULL");
  await addColumn("bookings", "base_amount", "DECIMAL(12,2) NULL");
  await addColumn("bookings", "addons_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("bookings", "discount_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("bookings", "tax_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("bookings", "service_fee", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  if (!(await indexExists("bookings", "idx_bookings_user"))) await pool.query("ALTER TABLE bookings ADD KEY idx_bookings_user (user_id, created_at)");
  if (!(await constraintExists("bookings", "fk_bookings_user"))) await pool.query("ALTER TABLE bookings ADD CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL");
  if (!(await constraintExists("bookings", "fk_bookings_return_schedule"))) await pool.query("ALTER TABLE bookings ADD CONSTRAINT fk_bookings_return_schedule FOREIGN KEY (return_schedule_id) REFERENCES flight_schedules(id)");
  if (!(await constraintExists("bookings", "fk_bookings_return_fare"))) await pool.query("ALTER TABLE bookings ADD CONSTRAINT fk_bookings_return_fare FOREIGN KEY (return_fare_id) REFERENCES fares(id)");

  await addColumn("passengers", "date_of_birth", "DATE NULL");
  await addColumn("passengers", "gender", "ENUM('male','female','other') NULL");
  await addColumn("passengers", "nationality", "VARCHAR(80) NULL");
  await addColumn("passengers", "document_type", "VARCHAR(20) NULL");
  await addColumn("passengers", "document_number", "VARCHAR(40) NULL");
  await addColumn("passengers", "seat_number", "VARCHAR(5) NULL");
  await addColumn("passengers", "return_seat_number", "VARCHAR(5) NULL");

  await addColumn("hotels", "property_type", "VARCHAR(40) NOT NULL DEFAULT 'hotel'");
  await addColumn("hotels", "distance_from_center_km", "DECIMAL(6,2) NULL");
  await addColumn("hotels", "check_in_time", "TIME NULL");
  await addColumn("hotels", "check_out_time", "TIME NULL");
  await addColumn("hotels", "cancellation_policy", "VARCHAR(1000) NULL");
  await addColumn("hotels", "free_cancellation_hours", "SMALLINT UNSIGNED NULL");
  await addColumn("hotels", "payment_policy", "ENUM('pay_at_hotel','partial','full') NOT NULL DEFAULT 'pay_at_hotel'");
  await addColumn("hotels", "prepayment_percent", "TINYINT UNSIGNED NULL");

  await addColumn("hotel_reservations", "adults", "TINYINT UNSIGNED NULL");
  await addColumn("hotel_reservations", "children", "TINYINT UNSIGNED NOT NULL DEFAULT 0");
  await addColumn("hotel_reservations", "special_requests", "VARCHAR(500) NULL");
  await addColumn("hotel_reservations", "discount_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("hotel_reservations", "tax_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("hotel_reservations", "service_fee", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("hotel_reservations", "amount_due_now", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("hotel_reservations", "amount_paid", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await extendEnum("hotel_reservations", "payment_status", "PARTIALLY_PAID", "ENUM('PENDING','PARTIALLY_PAID','PAID','FAILED','REFUNDED') NOT NULL DEFAULT 'PENDING'");

  await addColumn("taxi_routes", "pickup_lat", "DECIMAL(10,7) NULL");
  await addColumn("taxi_routes", "pickup_lng", "DECIMAL(10,7) NULL");
  await addColumn("taxi_routes", "dropoff_lat", "DECIMAL(10,7) NULL");
  await addColumn("taxi_routes", "dropoff_lng", "DECIMAL(10,7) NULL");

  await addColumn("taxi_bookings", "vehicle_type_id", "BIGINT UNSIGNED NULL");
  await addColumn("taxi_bookings", "vehicle_type_name", "VARCHAR(100) NULL");
  await addColumn("taxi_bookings", "driver_id", "BIGINT UNSIGNED NULL");
  await addColumn("taxi_bookings", "base_fare", "DECIMAL(12,2) NULL");
  await addColumn("taxi_bookings", "distance_fare", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("taxi_bookings", "discount_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("taxi_bookings", "tax_amount", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("taxi_bookings", "service_fee", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("taxi_bookings", "distance_km", "DECIMAL(8,2) NULL");
  await addColumn("taxi_bookings", "estimated_minutes", "SMALLINT UNSIGNED NULL");
  if (!(await constraintExists("taxi_bookings", "fk_taxi_bookings_vehicle_type"))) await pool.query("ALTER TABLE taxi_bookings ADD CONSTRAINT fk_taxi_bookings_vehicle_type FOREIGN KEY (vehicle_type_id) REFERENCES taxi_vehicle_types(id) ON DELETE SET NULL");
  if (!(await constraintExists("taxi_bookings", "fk_taxi_bookings_driver"))) await pool.query("ALTER TABLE taxi_bookings ADD CONSTRAINT fk_taxi_bookings_driver FOREIGN KEY (driver_id) REFERENCES taxi_drivers(id) ON DELETE SET NULL");
}

/** 006: bus operator policies, bus or jeep, and the stops a traveller chose. Existing rows keep their values. */
async function addBusDetailColumns() {
  await addColumn("bus_operators", "luggage_policy", "VARCHAR(500) NULL");
  await addColumn("bus_operators", "cancellation_policy", "VARCHAR(1000) NULL");
  await addColumn("buses", "vehicle_category", "ENUM('bus','jeep') NOT NULL DEFAULT 'bus'");
  await addColumn("bus_bookings", "boarding_point", "VARCHAR(180) NULL");
  await addColumn("bus_bookings", "dropping_point", "VARCHAR(180) NULL");
}

async function addFlightBookingColumns() {
  await addColumn("airlines", "logo_url", "VARCHAR(500) NULL");
  await addColumn("flight_schedules", "source_url", "VARCHAR(1000) NULL AFTER data_source");
  await addColumn("flight_schedules", "source_checked_on", "DATE NULL AFTER source_url");
  await addColumn("fares", "checked_baggage_kg", "SMALLINT UNSIGNED NULL");
  await addColumn("fares", "cabin_baggage_kg", "SMALLINT UNSIGNED NULL");
  await addColumn("fares", "cancellation_policy", "VARCHAR(1000) NULL");
  await addColumn("fares", "booking_conditions", "VARCHAR(1000) NULL");
  await addColumn("bookings", "itinerary_number", "VARCHAR(20) NULL");
  await addColumn("bookings", "confirmed_at", "DATETIME NULL");
  if (!(await indexExists("bookings", "uq_bookings_itinerary_number"))) {
    await pool.query("ALTER TABLE bookings ADD UNIQUE KEY uq_bookings_itinerary_number (itinerary_number)");
  }
  await addColumn("passengers", "document_country", "VARCHAR(80) NULL AFTER document_number");
  await addColumn("passengers", "document_expiry", "DATE NULL AFTER document_country");
}

async function columnIsNullable(tableName, columnName) {
  const [rows] = await pool.execute(
    `SELECT is_nullable AS nullable FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [tableName, columnName],
  );
  return rows[0]?.nullable === "YES";
}

async function columnLength(tableName, columnName) {
  const [rows] = await pool.execute(
    `SELECT character_maximum_length AS length FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [tableName, columnName],
  );
  return Number(rows[0]?.length || 0);
}

async function addIndex(tableName, indexName, definition) {
  if (!(await indexExists(tableName, indexName))) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD ${definition}`);
    console.log(`Added ${tableName}.${indexName}`);
  }
}

async function addForeignKey(tableName, constraintName, definition) {
  if (!(await constraintExists(tableName, constraintName))) {
    await pool.query(`ALTER TABLE \`${tableName}\` ADD CONSTRAINT \`${constraintName}\` ${definition}`);
    console.log(`Added ${tableName}.${constraintName}`);
  }
}

/**
 * 010: driver and provider roles, driver approval/availability/location, on-demand taxi rides, refund-pending
 * payment states and provider ownership of operators and hotels. Every change is a new nullable/defaulted
 * column, a widened column, a relaxed NOT NULL or an enum gaining values; existing rows keep their values.
 */
async function addOperationsColumns() {
  await extendEnum("users", "role", "driver", "ENUM('customer','admin','driver','provider') NOT NULL DEFAULT 'customer'");
  await addColumn("users", "phone", "VARCHAR(30) NULL AFTER email");

  // Drivers created by an admin before this migration were already working, so they count as approved.
  await addColumn("taxi_drivers", "user_id", "BIGINT UNSIGNED NULL AFTER id");
  await addColumn("taxi_drivers", "approval_status", "ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'approved' AFTER status");
  await addColumn("taxi_drivers", "availability", "ENUM('offline','online') NOT NULL DEFAULT 'offline' AFTER approval_status");
  await addColumn("taxi_drivers", "current_lat", "DECIMAL(10,7) NULL");
  await addColumn("taxi_drivers", "current_lng", "DECIMAL(10,7) NULL");
  await addColumn("taxi_drivers", "location_updated_at", "DATETIME NULL");
  await addColumn("taxi_drivers", "current_booking_id", "BIGINT UNSIGNED NULL");
  await addColumn("taxi_drivers", "vehicle_color", "VARCHAR(40) NULL");
  await addColumn("taxi_drivers", "license_expiry", "DATE NULL");
  await addColumn("taxi_drivers", "review_note", "VARCHAR(500) NULL");
  await addColumn("taxi_drivers", "reviewed_by", "BIGINT UNSIGNED NULL");
  await addColumn("taxi_drivers", "reviewed_at", "DATETIME NULL");
  await addIndex("taxi_drivers", "uq_taxi_drivers_user", "UNIQUE KEY uq_taxi_drivers_user (user_id)");
  // A driver row points at no more than one ride, and a ride can be the current ride of only one driver.
  await addIndex("taxi_drivers", "uq_taxi_drivers_current_booking", "UNIQUE KEY uq_taxi_drivers_current_booking (current_booking_id)");
  await addIndex("taxi_drivers", "idx_taxi_drivers_dispatch", "KEY idx_taxi_drivers_dispatch (approval_status, availability, vehicle_type_id)");
  await addForeignKey("taxi_drivers", "fk_taxi_drivers_user", "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL");
  await addForeignKey("taxi_drivers", "fk_taxi_drivers_reviewer", "FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL");

  // On-demand rides have no fixed route, so route_id becomes optional; addresses from map search can be long.
  if (!(await columnIsNullable("taxi_bookings", "route_id"))) {
    await pool.query("ALTER TABLE taxi_bookings MODIFY route_id BIGINT UNSIGNED NULL");
    console.log("Made taxi_bookings.route_id optional");
  }
  for (const column of ["pickup_location", "destination"]) {
    if ((await columnLength("taxi_bookings", column)) < 255) {
      await pool.query(`ALTER TABLE taxi_bookings MODIFY ${column} VARCHAR(255) NOT NULL`);
      console.log(`Widened taxi_bookings.${column}`);
    }
  }
  await extendEnum(
    "taxi_bookings",
    "status",
    "SEARCHING_DRIVER",
    "ENUM('REQUESTED','SEARCHING_DRIVER','DRIVER_ASSIGNED','ACCEPTED','DRIVER_ARRIVING','ARRIVED','IN_PROGRESS','COMPLETED','CANCELLED','NO_DRIVER_FOUND','PENDING','CONFIRMED','ON_TRIP') NOT NULL DEFAULT 'REQUESTED'",
  );
  await extendEnum("taxi_bookings", "payment_status", "REFUND_PENDING", "ENUM('PENDING','PAID','FAILED','REFUND_PENDING','REFUNDED') NOT NULL DEFAULT 'PENDING'");
  await addColumn("taxi_bookings", "ride_type", "ENUM('route','on_demand') NOT NULL DEFAULT 'route' AFTER route_id");
  await addColumn("taxi_bookings", "pickup_lat", "DECIMAL(10,7) NULL");
  await addColumn("taxi_bookings", "pickup_lng", "DECIMAL(10,7) NULL");
  await addColumn("taxi_bookings", "dropoff_lat", "DECIMAL(10,7) NULL");
  await addColumn("taxi_bookings", "dropoff_lng", "DECIMAL(10,7) NULL");
  await addColumn("taxi_bookings", "route_polyline", "TEXT NULL");
  await addColumn("taxi_bookings", "dispatch_started_at", "DATETIME NULL");
  await addColumn("taxi_bookings", "offer_expires_at", "DATETIME NULL");
  await addColumn("taxi_bookings", "accepted_at", "DATETIME NULL");
  await addColumn("taxi_bookings", "arrived_at", "DATETIME NULL");
  await addColumn("taxi_bookings", "started_at", "DATETIME NULL");
  await addColumn("taxi_bookings", "completed_at", "DATETIME NULL");
  await addColumn("taxi_bookings", "cancelled_at", "DATETIME NULL");
  await addColumn("taxi_bookings", "cancelled_by", "ENUM('customer','driver','admin','system') NULL");
  await addColumn("taxi_bookings", "cancel_reason", "VARCHAR(255) NULL");
  await addColumn("taxi_bookings", "platform_fee", "DECIMAL(12,2) NULL");
  await addColumn("taxi_bookings", "driver_earning", "DECIMAL(12,2) NULL");
  await addColumn("taxi_bookings", "idempotency_key", "CHAR(36) NULL");
  await addColumn("taxi_bookings", "request_hash", "CHAR(64) NULL");
  await addIndex("taxi_bookings", "uq_taxi_bookings_idempotency_key", "UNIQUE KEY uq_taxi_bookings_idempotency_key (idempotency_key)");
  await addIndex("taxi_bookings", "idx_taxi_bookings_dispatch", "KEY idx_taxi_bookings_dispatch (status, pickup_date, pickup_time)");
  await addIndex("taxi_bookings", "idx_taxi_bookings_driver", "KEY idx_taxi_bookings_driver (driver_id, status)");
  await addForeignKey("taxi_drivers", "fk_taxi_drivers_current_booking", "FOREIGN KEY (current_booking_id) REFERENCES taxi_bookings(id) ON DELETE SET NULL");

  // Payment states for refunds. A refund starts as REFUND_PENDING and becomes REFUNDED once an admin approves it.
  await extendEnum("demo_payments", "payment_status", "REFUND_PENDING", "ENUM('PENDING','SUCCESS','FAILED','CANCELLED','REFUND_PENDING','REFUNDED') NOT NULL DEFAULT 'PENDING'");
  await extendEnum("service_payments", "payment_status", "REFUND_PENDING", "ENUM('PENDING','SUCCESS','FAILED','CANCELLED','REFUND_PENDING','REFUNDED') NOT NULL DEFAULT 'PENDING'");
  await extendEnum("bus_bookings", "payment_status", "REFUND_PENDING", "ENUM('PENDING','PAID','FAILED','REFUND_PENDING','REFUNDED') NOT NULL DEFAULT 'PENDING'");
  await extendEnum("hotel_reservations", "payment_status", "REFUND_PENDING", "ENUM('PENDING','PARTIALLY_PAID','PAID','FAILED','REFUND_PENDING','REFUNDED') NOT NULL DEFAULT 'PENDING'");

  for (const table of ["bookings", "bus_bookings", "hotel_reservations"]) {
    await addColumn(table, "cancelled_at", "DATETIME NULL");
    await addColumn(table, "cancel_reason", "VARCHAR(255) NULL");
  }

  // Which provider account manages an operator or a hotel. NULL = managed by Tripzo admins only.
  for (const table of ["bus_operators", "hotels"]) {
    await addColumn(table, "provider_id", "BIGINT UNSIGNED NULL");
    await addIndex(table, `idx_${table}_provider`, `KEY idx_${table}_provider (provider_id)`);
    await addForeignKey(table, `fk_${table}_provider`, "FOREIGN KEY (provider_id) REFERENCES service_providers(id) ON DELETE SET NULL");
  }
}

async function migrate() {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version VARCHAR(120) NOT NULL PRIMARY KEY,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  await archiveLegacyTables();
  await runSqlFile(CORE_SCHEMA);
  await runSqlFile(SITE_CONTENT);
  await addColumn("airports", "timezone", "VARCHAR(64) NULL");
  await addColumn("airlines", "icao_code", "CHAR(3) NULL");
  await addColumn("bookings", "travel_date", "DATE NULL");
  await addColumn("bookings", "fare_id", "BIGINT UNSIGNED NULL");
  await addColumn("bookings", "idempotency_key", "CHAR(36) NULL");
  await addColumn("bookings", "request_hash", "CHAR(64) NULL");
  await addColumn("bookings", "is_demo", "TINYINT(1) NOT NULL DEFAULT 1");

  if (!(await indexExists("bookings", "uq_bookings_idempotency_key"))) {
    await pool.query(
      "ALTER TABLE bookings ADD UNIQUE KEY uq_bookings_idempotency_key (idempotency_key)",
    );
  }

  if (!(await constraintExists("bookings", "fk_bookings_fare"))) {
    await pool.query(
      "ALTER TABLE bookings ADD CONSTRAINT fk_bookings_fare FOREIGN KEY (fare_id) REFERENCES fares (id)",
    );
  }

  if (
    !(await indexExists(
      "flight_offers",
      "uq_flight_offers_provider_offer_id",
    ))
  ) {
    await pool.query(
      "ALTER TABLE flight_offers ADD UNIQUE KEY uq_flight_offers_provider_offer_id (provider_offer_id)",
    );
  }

  await addColumn("airlines", "country", "VARCHAR(100) NULL");
  await addColumn("airports", "icao_code", "CHAR(4) NULL");
  await addColumn("demo_payments", "currency", "CHAR(3) NOT NULL DEFAULT 'NPR'");
  await addColumn("demo_payments", "provider", "VARCHAR(40) NOT NULL DEFAULT 'demo'");

  const [bookingStatus] = await pool.execute(
    `SELECT column_type FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = 'bookings' AND column_name = 'booking_status'`,
  );
  const bookingStatusType = bookingStatus[0]?.COLUMN_TYPE ?? Object.values(bookingStatus[0] || {})[0];
  if (bookingStatus.length && !String(bookingStatusType || "").includes("COMPLETED")) {
    await pool.query("ALTER TABLE bookings MODIFY booking_status ENUM('PENDING_PAYMENT','CONFIRMED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING_PAYMENT'");
  }

  if (!(await tableExists("hotels"))) {
    await pool.query(`CREATE TABLE hotels (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, name VARCHAR(180) NOT NULL,
      description TEXT NULL, address VARCHAR(255) NOT NULL, city VARCHAR(100) NOT NULL,
      country VARCHAR(100) NOT NULL, country_code CHAR(2) NOT NULL,
      latitude DECIMAL(10,7) NULL, longitude DECIMAL(10,7) NULL,
      star_rating TINYINT UNSIGNED NULL, phone VARCHAR(30) NULL, email VARCHAR(254) NULL,
      website VARCHAR(255) NULL, image_url VARCHAR(1000) NULL,
      status ENUM('active','inactive') NOT NULL DEFAULT 'active',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id), KEY idx_hotels_city (city), KEY idx_hotels_status (status)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  await addColumn("hotels", "rating", "DECIMAL(2,1) NULL");
  await addColumn("hotels", "slug", "VARCHAR(180) NULL");
  await addColumn("hotels", "wifi", "VARCHAR(100) NULL");
  await addColumn("hotels", "shower", "VARCHAR(100) NULL");
  if (!(await indexExists("hotels", "uq_hotels_slug"))) {
    await pool.query("ALTER TABLE hotels ADD UNIQUE KEY uq_hotels_slug (slug)");
  }
  await populateExistingSlugs("hotels", "name", "hotel");
  if (!(await tableExists("hotel_amenities"))) {
    await pool.query(`CREATE TABLE hotel_amenities (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, hotel_id BIGINT UNSIGNED NOT NULL,
      amenity_name VARCHAR(100) NOT NULL, PRIMARY KEY(id),
      KEY idx_hotel_amenities_hotel (hotel_id),
      CONSTRAINT fk_hotel_amenities_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  if (!(await tableExists("hotel_images"))) {
    await pool.query(`CREATE TABLE hotel_images (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, hotel_id BIGINT UNSIGNED NOT NULL,
      image_url VARCHAR(1000) NOT NULL, image_type VARCHAR(50) NULL, alt_text VARCHAR(255) NULL,
      sort_order INT NOT NULL DEFAULT 0, is_primary TINYINT(1) NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(id),
      KEY idx_hotel_images_hotel (hotel_id, sort_order),
      CONSTRAINT fk_hotel_images_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  if (!(await tableExists("hotel_nearby_places"))) {
    await pool.query(`CREATE TABLE hotel_nearby_places (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, hotel_id BIGINT UNSIGNED NOT NULL,
      name VARCHAR(180) NOT NULL, category VARCHAR(100) NULL, distance_km DECIMAL(8,2) NULL,
      estimated_minutes INT NULL, latitude DECIMAL(10,7) NULL, longitude DECIMAL(10,7) NULL,
      PRIMARY KEY(id), KEY idx_hotel_nearby (hotel_id, distance_km),
      CONSTRAINT fk_hotel_nearby_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  if (!(await tableExists("hotel_rooms"))) {
    await pool.query(`CREATE TABLE hotel_rooms (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, hotel_id BIGINT UNSIGNED NOT NULL,
      room_name VARCHAR(120) NOT NULL, room_type VARCHAR(80) NOT NULL, description TEXT NULL,
      capacity TINYINT UNSIGNED NOT NULL, bed_type VARCHAR(80) NULL,
      price_per_night DECIMAL(12,2) NOT NULL, currency CHAR(3) NOT NULL DEFAULT 'NPR',
      total_rooms SMALLINT UNSIGNED NOT NULL, available_rooms SMALLINT UNSIGNED NOT NULL,
      status ENUM('active','inactive') NOT NULL DEFAULT 'active',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id), KEY idx_hotel_rooms_hotel_status (hotel_id, status),
      CONSTRAINT fk_hotel_rooms_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(id),
      CONSTRAINT chk_hotel_room_capacity CHECK (capacity > 0),
      CONSTRAINT chk_hotel_room_price CHECK (price_per_night >= 0),
      CONSTRAINT chk_hotel_room_availability CHECK (available_rooms <= total_rooms)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  await addColumn("hotel_rooms", "beds", "VARCHAR(100) NULL");
  if (!(await tableExists("admin_audit_logs"))) {
    await pool.query(`CREATE TABLE admin_audit_logs (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, admin_user_id BIGINT UNSIGNED NOT NULL,
      action VARCHAR(80) NOT NULL, entity_type VARCHAR(60) NOT NULL,
      entity_id VARCHAR(64) NULL, description VARCHAR(500) NOT NULL,
      ip_address VARCHAR(45) NULL, user_agent VARCHAR(500) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id), KEY idx_admin_audit_created (created_at),
      KEY idx_admin_audit_entity (entity_type, entity_id),
      CONSTRAINT fk_admin_audit_user FOREIGN KEY (admin_user_id) REFERENCES users(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }

  if (!(await tableExists("hotel_reservations"))) {
    await pool.query(`CREATE TABLE hotel_reservations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      hotel_id BIGINT UNSIGNED NOT NULL,
      room_id BIGINT UNSIGNED NOT NULL,
      guest_name VARCHAR(180) NOT NULL,
      guest_email VARCHAR(254) NOT NULL,
      guest_phone VARCHAR(30) NULL,
      check_in DATE NOT NULL,
      check_out DATE NOT NULL,
      guests TINYINT UNSIGNED NOT NULL,
      nights SMALLINT UNSIGNED NOT NULL,
      total_amount DECIMAL(12,2) NOT NULL,
      currency CHAR(3) NOT NULL DEFAULT 'NPR',
      status ENUM('PENDING','CONFIRMED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id), KEY idx_hotel_reservations_status_date (status, check_in),
      KEY idx_hotel_reservations_guest (guest_email),
      CONSTRAINT fk_hotel_reservations_hotel FOREIGN KEY (hotel_id) REFERENCES hotels(id),
      CONSTRAINT fk_hotel_reservations_room FOREIGN KEY (room_id) REFERENCES hotel_rooms(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  await addColumn("hotel_reservations", "room_count", "SMALLINT UNSIGNED NOT NULL DEFAULT 1");
  await addColumn("hotel_reservations", "price_per_night", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("hotel_reservations", "subtotal", "DECIMAL(12,2) NOT NULL DEFAULT 0");
  await addColumn("hotel_reservations", "booking_reference", "VARCHAR(40) NULL");
  await addColumn("hotel_reservations", "payment_method", "VARCHAR(32) NOT NULL DEFAULT 'cash'");
  await addColumn("hotel_reservations", "payment_status", "ENUM('PENDING','PAID','FAILED','REFUNDED') NOT NULL DEFAULT 'PENDING'");
  await addColumn("hotel_reservations", "user_id", "BIGINT UNSIGNED NULL");
  if (!(await indexExists("hotel_reservations", "idx_hotel_reservations_user"))) await pool.query("ALTER TABLE hotel_reservations ADD KEY idx_hotel_reservations_user (user_id, created_at)");
  if (!(await constraintExists("hotel_reservations", "fk_hotel_reservations_user"))) await pool.query("ALTER TABLE hotel_reservations ADD CONSTRAINT fk_hotel_reservations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL");
  if (!(await indexExists("hotel_reservations", "uq_hotel_reservation_reference"))) {
    await pool.query("ALTER TABLE hotel_reservations ADD UNIQUE KEY uq_hotel_reservation_reference (booking_reference)");
  }
  if (!(await indexExists("hotel_reservations", "idx_hotel_room_dates_status"))) {
    await pool.query("ALTER TABLE hotel_reservations ADD KEY idx_hotel_room_dates_status (room_id, status, check_in, check_out)");
  }
  await addColumn("hotel_images", "alt_text", "VARCHAR(255) NULL");
  await addColumn("hotel_images", "is_primary", "TINYINT(1) NOT NULL DEFAULT 0");
  if (!(await tableExists("taxi_routes"))) {
    await pool.query(`CREATE TABLE taxi_routes (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      pickup_location VARCHAR(180) NOT NULL,
      destination VARCHAR(180) NOT NULL,
      description VARCHAR(500) NULL,
      fare DECIMAL(12,2) NOT NULL,
      currency CHAR(3) NOT NULL DEFAULT 'NPR',
      estimated_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 30,
      vehicle_type VARCHAR(100) NOT NULL DEFAULT 'Standard Taxi',
      status ENUM('active','inactive') NOT NULL DEFAULT 'active',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id), KEY idx_taxi_routes_status (status),
      CONSTRAINT chk_taxi_route_fare CHECK (fare >= 0)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  await addColumn("taxi_routes", "slug", "VARCHAR(180) NULL");
  await addColumn("taxi_routes", "estimated_distance_km", "DECIMAL(8,2) NULL");
  await addColumn("taxi_routes", "max_passengers", "TINYINT UNSIGNED NOT NULL DEFAULT 4");
  if (!(await indexExists("taxi_routes", "uq_taxi_routes_slug"))) {
    await pool.query("ALTER TABLE taxi_routes ADD UNIQUE KEY uq_taxi_routes_slug (slug)");
  }
  await populateExistingSlugs("taxi_routes", "CONCAT(pickup_location, ' to ', destination)", "taxi-route");
  if (!(await tableExists("taxi_bookings"))) {
    await pool.query(`CREATE TABLE taxi_bookings (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      route_id BIGINT UNSIGNED NOT NULL,
      customer_name VARCHAR(180) NOT NULL,
      customer_phone VARCHAR(30) NOT NULL,
      pickup_location VARCHAR(180) NOT NULL,
      destination VARCHAR(180) NOT NULL,
      pickup_date DATE NOT NULL,
      pickup_time TIME NOT NULL,
      passengers TINYINT UNSIGNED NOT NULL,
      fare DECIMAL(12,2) NOT NULL,
      currency CHAR(3) NOT NULL DEFAULT 'NPR',
      status ENUM('PENDING','CONFIRMED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id), KEY idx_taxi_bookings_status_date (status, pickup_date),
      CONSTRAINT fk_taxi_bookings_route FOREIGN KEY (route_id) REFERENCES taxi_routes(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  }
  await addColumn("taxi_bookings", "booking_reference", "VARCHAR(40) NULL");
  await addColumn("taxi_bookings", "payment_method", "VARCHAR(32) NOT NULL DEFAULT 'cash'");
  await addColumn("taxi_bookings", "payment_status", "ENUM('PENDING','PAID','FAILED','REFUNDED') NOT NULL DEFAULT 'PENDING'");
  await addColumn("taxi_bookings", "customer_email", "VARCHAR(254) NULL");
  await addColumn("taxi_bookings", "pickup_note", "VARCHAR(500) NULL");
  await addColumn("taxi_bookings", "driver_name", "VARCHAR(180) NULL");
  await addColumn("taxi_bookings", "driver_phone", "VARCHAR(30) NULL");
  await addColumn("taxi_bookings", "vehicle_number", "VARCHAR(40) NULL");
  await addColumn("taxi_bookings", "driver_lat", "DECIMAL(10,7) NULL");
  await addColumn("taxi_bookings", "driver_lng", "DECIMAL(10,7) NULL");
  await addColumn("taxi_bookings", "location_updated_at", "TIMESTAMP NULL");
  await addColumn("taxi_bookings", "user_id", "BIGINT UNSIGNED NULL");
  if (!(await indexExists("taxi_bookings", "idx_taxi_bookings_user"))) await pool.query("ALTER TABLE taxi_bookings ADD KEY idx_taxi_bookings_user (user_id, created_at)");
  if (!(await constraintExists("taxi_bookings", "fk_taxi_bookings_user"))) await pool.query("ALTER TABLE taxi_bookings ADD CONSTRAINT fk_taxi_bookings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL");
  const [taxiStatus] = await pool.execute(
    `SELECT column_type FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'taxi_bookings' AND column_name = 'status'`,
  );
  const taxiStatusType = taxiStatus[0]?.COLUMN_TYPE ?? Object.values(taxiStatus[0] || {})[0];
  if (taxiStatus.length && !String(taxiStatusType || "").includes("DRIVER_ASSIGNED")) {
    await pool.query("ALTER TABLE taxi_bookings MODIFY status ENUM('PENDING','CONFIRMED','DRIVER_ASSIGNED','DRIVER_ARRIVING','ON_TRIP','COMPLETED','CANCELLED') NOT NULL DEFAULT 'PENDING'");
  }
  if (!(await indexExists("taxi_bookings", "uq_taxi_booking_reference"))) {
    await pool.query("ALTER TABLE taxi_bookings ADD UNIQUE KEY uq_taxi_booking_reference (booking_reference)");
  }

  await runSqlFile(BOOKING_PLATFORM);
  await addBookingPlatformColumns();

  // The original schema was imported before this migration runner existed.
  // Mark its known additive booking migration as present, then record this
  // idempotent management migration after all of its checks have succeeded.
  await pool.execute(
    "INSERT IGNORE INTO schema_migrations (version) VALUES (?), (?), (?), (?)",
    ["001_demo_booking_workflow", "002_admin_management", "003_core_schema", "004_site_content"],
  );
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["005_booking_platform"]);

  await runSqlFile(BUS_DETAILS);
  await addBusDetailColumns();
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["006_bus_details"]);

  await addColumn("bus_schedules", "effective_until", "DATE NULL");
  await addColumn("bus_schedules", "operating_days", "JSON NULL");
  await addColumn("bus_bookings", "travel_date", "DATE NULL");
  await pool.execute(
    `UPDATE bus_bookings bk JOIN bus_schedules s ON s.id = bk.schedule_id
     SET bk.travel_date = DATE(s.departure_at) WHERE bk.travel_date IS NULL`,
  );
  await pool.query("ALTER TABLE bus_bookings MODIFY travel_date DATE NOT NULL");
  await addIndex("bus_bookings", "idx_bus_bookings_occurrence", "KEY idx_bus_bookings_occurrence (schedule_id, travel_date, status)");
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["013_bus_recurring_schedules"]);

  const [legacyBusRecurrenceMigration] = await pool.execute(
    "SELECT version FROM schema_migrations WHERE version = ?",
    ["014_restore_legacy_daily_bus_schedules"],
  );
  if (!legacyBusRecurrenceMigration.length) {
    const [restoredSchedules] = await pool.execute(
      `UPDATE bus_schedules s
       SET s.schedule_status = 'scheduled'
       WHERE s.schedule_status = 'completed'
         AND s.operating_days IS NULL
         AND s.effective_until IS NULL
         AND s.departure_at < NOW()
         AND s.arrival_at < NOW()
         AND s.created_at < s.departure_at
         AND NOT EXISTS (
           SELECT 1 FROM admin_audit_logs a
           WHERE a.entity_type = 'bus-schedules'
             AND a.entity_id = CAST(s.id AS CHAR)
             AND a.action = 'update'
         )`,
    );
    await pool.execute(
      "INSERT INTO schema_migrations (version) VALUES (?)",
      ["014_restore_legacy_daily_bus_schedules"],
    );
    if (restoredSchedules.affectedRows) {
      console.log(`Restored ${restoredSchedules.affectedRows} legacy daily Bus/Jeep schedule(s).`);
    }
  }

  // A destinations table created before source_url existed needs the column before the starter INSERT runs.
  if (await tableExists("destinations")) await addColumn("destinations", "source_url", "VARCHAR(1000) NULL AFTER summary");
  await runSqlFile(DESTINATIONS);
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["007_destinations"]);

  await addFlightBookingColumns();
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["008_flight_booking"]);

  await runSqlFile(TRIP_PLANS);
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["009_trip_plans"]);

  await runSqlFile(OPERATIONS);
  await addOperationsColumns();
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["010_operations"]);

  await runSqlFile(PAGE_BANNERS);
  await addColumn("page_banners", "foreground_image", "VARCHAR(500) NULL AFTER background_image");
  await addColumn("page_banners", "background_image_credit", "VARCHAR(255) NULL AFTER foreground_image");
  await addColumn("page_banners", "background_image_source_url", "VARCHAR(1000) NULL AFTER background_image_credit");
  await addIndex("page_banners", "idx_page_banners_schedule", "KEY idx_page_banners_schedule (is_active, start_at, end_at)");
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["011_page_banners"]);

  await runSqlFile(PAGE_BANNER_STARTERS);
  await pool.execute("INSERT IGNORE INTO schema_migrations (version) VALUES (?)", ["012_page_banner_starters"]);
  console.log("Tripzo database migrations complete.");
}

try {
  await migrate();
} catch (error) {
  console.error("Migration failed:", error.code ? `${error.code} ${error.sqlMessage || ""}`.trim() : error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
