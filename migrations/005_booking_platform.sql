-- Booking platform: fee settings, a shared payment ledger for hotel/taxi/bus,
-- flight add-ons, taxi vehicles and drivers, and bus inventory and bookings.
-- Every statement is CREATE TABLE IF NOT EXISTS, so it is safe to run repeatedly.
-- Column additions to existing tables are made by scripts/migrate.js.

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(80) NOT NULL,
  setting_value VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_type ENUM('hotel','taxi','bus') NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  provider VARCHAR(40) NOT NULL DEFAULT 'demo',
  payment_status ENUM('PENDING','SUCCESS','FAILED') NOT NULL DEFAULT 'PENDING',
  transaction_reference VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_service_payments_booking (booking_type, booking_id),
  KEY idx_service_payments_status (payment_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS flight_addons (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  category ENUM('baggage','meal','other') NOT NULL DEFAULT 'other',
  description VARCHAR(255) NULL,
  price DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_flight_addons_status (status, sort_order),
  CONSTRAINT chk_flight_addon_price CHECK (price >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS booking_addons (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  addon_id BIGINT UNSIGNED NULL,
  passenger_index TINYINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(20) NOT NULL,
  price DECIMAL(12,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_booking_addons_booking (booking_id),
  CONSTRAINT fk_booking_addons_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_booking_addons_addon FOREIGN KEY (addon_id) REFERENCES flight_addons (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS taxi_vehicle_types (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  image_url VARCHAR(1000) NULL,
  passenger_capacity TINYINT UNSIGNED NOT NULL DEFAULT 4,
  luggage_capacity TINYINT UNSIGNED NOT NULL DEFAULT 2,
  base_fare DECIMAL(12,2) NOT NULL DEFAULT 0,
  per_km_rate DECIMAL(12,2) NOT NULL DEFAULT 0,
  per_minute_rate DECIMAL(12,2) NOT NULL DEFAULT 0,
  typical_eta_minutes SMALLINT UNSIGNED NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_taxi_vehicle_types_status (status, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS taxi_drivers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(180) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  license_number VARCHAR(40) NULL,
  vehicle_type_id BIGINT UNSIGNED NULL,
  vehicle_number VARCHAR(40) NOT NULL,
  vehicle_model VARCHAR(100) NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_taxi_drivers_status (status),
  CONSTRAINT fk_taxi_drivers_vehicle_type FOREIGN KEY (vehicle_type_id) REFERENCES taxi_vehicle_types (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bus_operators (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(254) NULL,
  logo_url VARCHAR(1000) NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bus_operators_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS buses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  operator_id BIGINT UNSIGNED NOT NULL,
  bus_number VARCHAR(30) NOT NULL,
  bus_type VARCHAR(60) NOT NULL,
  seat_rows TINYINT UNSIGNED NOT NULL DEFAULT 10,
  seats_left TINYINT UNSIGNED NOT NULL DEFAULT 2,
  seats_right TINYINT UNSIGNED NOT NULL DEFAULT 2,
  back_row_seats TINYINT UNSIGNED NOT NULL DEFAULT 0,
  amenities VARCHAR(500) NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_buses_operator (operator_id, status),
  CONSTRAINT fk_buses_operator FOREIGN KEY (operator_id) REFERENCES bus_operators (id),
  CONSTRAINT chk_bus_layout CHECK (seat_rows BETWEEN 1 AND 30 AND seats_left <= 3 AND seats_right <= 3 AND back_row_seats <= 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bus_routes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  origin_city VARCHAR(100) NOT NULL,
  destination_city VARCHAR(100) NOT NULL,
  boarding_point VARCHAR(180) NULL,
  dropping_point VARCHAR(180) NULL,
  distance_km DECIMAL(8,2) NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bus_routes_cities (origin_city, destination_city, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bus_schedules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  route_id BIGINT UNSIGNED NOT NULL,
  bus_id BIGINT UNSIGNED NOT NULL,
  departure_at DATETIME NOT NULL,
  arrival_at DATETIME NOT NULL,
  effective_until DATE NULL,
  operating_days JSON NULL,
  fare DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  reserved_seats JSON NULL,
  schedule_status ENUM('scheduled','cancelled','completed') NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_bus_schedules_route_date (route_id, departure_at, schedule_status),
  CONSTRAINT fk_bus_schedules_route FOREIGN KEY (route_id) REFERENCES bus_routes (id),
  CONSTRAINT fk_bus_schedules_bus FOREIGN KEY (bus_id) REFERENCES buses (id),
  CONSTRAINT chk_bus_schedule_fare CHECK (fare >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bus_bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_reference VARCHAR(40) NOT NULL,
  schedule_id BIGINT UNSIGNED NOT NULL,
  travel_date DATE NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  contact_name VARCHAR(180) NOT NULL,
  contact_email VARCHAR(254) NOT NULL,
  contact_phone VARCHAR(30) NOT NULL,
  seat_count TINYINT UNSIGNED NOT NULL,
  base_amount DECIMAL(12,2) NOT NULL,
  discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  service_fee DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  status ENUM('PENDING','CONFIRMED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING',
  payment_status ENUM('PENDING','PAID','FAILED','REFUNDED') NOT NULL DEFAULT 'PENDING',
  idempotency_key CHAR(36) NULL,
  request_hash CHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bus_bookings_reference (booking_reference),
  UNIQUE KEY uq_bus_bookings_idempotency (idempotency_key),
  KEY idx_bus_bookings_schedule (schedule_id, travel_date, status),
  KEY idx_bus_bookings_user (user_id, created_at),
  CONSTRAINT fk_bus_bookings_schedule FOREIGN KEY (schedule_id) REFERENCES bus_schedules (id),
  CONSTRAINT fk_bus_bookings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bus_booking_passengers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  seat_number VARCHAR(5) NOT NULL,
  full_name VARCHAR(180) NOT NULL,
  age TINYINT UNSIGNED NOT NULL,
  gender ENUM('male','female','other') NULL,
  PRIMARY KEY (id),
  KEY idx_bus_passengers_booking (booking_id),
  CONSTRAINT fk_bus_passengers_booking FOREIGN KEY (booking_id) REFERENCES bus_bookings (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
