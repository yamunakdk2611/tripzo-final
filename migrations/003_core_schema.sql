-- Core tables the application queries. Every statement is CREATE TABLE IF NOT EXISTS,
-- so existing tables and rows are never touched. Run through `npm run db:migrate`,
-- which executes this file before the additive steps of 001 and 002.
-- airports/airlines use INT UNSIGNED ids to match databases created before this file existed.

CREATE TABLE IF NOT EXISTS airports (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  iata_code VARCHAR(3) NOT NULL,
  icao_code CHAR(4) NULL,
  airport_name VARCHAR(255) NOT NULL,
  city VARCHAR(150) NOT NULL,
  country_code VARCHAR(10) NOT NULL,
  timezone VARCHAR(64) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id), UNIQUE KEY uq_airports_iata (iata_code), KEY idx_airports_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS airlines (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  airline_name VARCHAR(255) NOT NULL,
  iata_code VARCHAR(3) NOT NULL,
  icao_code CHAR(3) NULL,
  country VARCHAR(100) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id), UNIQUE KEY uq_airlines_iata (iata_code), KEY idx_airlines_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(180) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('customer','admin') NOT NULL DEFAULT 'customer',
  account_status ENUM('active','suspended') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id), UNIQUE KEY uq_users_email (email), KEY idx_users_role_status (role, account_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS flight_schedules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  airline_id INT UNSIGNED NOT NULL,
  departure_airport_id INT UNSIGNED NOT NULL,
  arrival_airport_id INT UNSIGNED NOT NULL,
  flight_number VARCHAR(15) NOT NULL,
  departure_at DATETIME NOT NULL,
  arrival_at DATETIME NOT NULL,
  schedule_status ENUM('scheduled','cancelled','completed') NOT NULL DEFAULT 'scheduled',
  data_source VARCHAR(100) NULL,
  effective_from DATE NULL,
  effective_until DATE NULL,
  operating_days JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_flight_schedules_route (departure_airport_id, arrival_airport_id, schedule_status),
  KEY idx_flight_schedules_departure (departure_at),
  CONSTRAINT fk_flight_schedules_airline FOREIGN KEY (airline_id) REFERENCES airlines (id),
  CONSTRAINT fk_flight_schedules_departure FOREIGN KEY (departure_airport_id) REFERENCES airports (id),
  CONSTRAINT fk_flight_schedules_arrival FOREIGN KEY (arrival_airport_id) REFERENCES airports (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fares (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  flight_schedule_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  fare_type VARCHAR(50) NOT NULL DEFAULT 'base_fare',
  fare_status ENUM('published','unverified','expired') NOT NULL DEFAULT 'unverified',
  fare_source VARCHAR(255) NULL,
  source_verified_at DATETIME NULL,
  valid_from DATETIME NULL,
  valid_until DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_fares_schedule (flight_schedule_id, fare_type, fare_status),
  CONSTRAINT fk_fares_schedule FOREIGN KEY (flight_schedule_id) REFERENCES flight_schedules (id),
  CONSTRAINT chk_fares_amount CHECK (amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS flight_offers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  provider VARCHAR(40) NULL,
  provider_offer_id VARCHAR(255) NULL,
  airline VARCHAR(150) NULL,
  flight_number VARCHAR(20) NULL,
  origin_code CHAR(3) NULL,
  destination_code CHAR(3) NULL,
  departure_at DATETIME NULL,
  arrival_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id), UNIQUE KEY uq_flight_offers_provider_offer_id (provider_offer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bookings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_reference VARCHAR(40) NOT NULL,
  flight_offer_id BIGINT UNSIGNED NULL,
  flight_schedule_id BIGINT UNSIGNED NULL,
  total_amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  booking_status ENUM('PENDING_PAYMENT','CONFIRMED','CANCELLED','COMPLETED') NOT NULL DEFAULT 'PENDING_PAYMENT',
  travel_date DATE NULL,
  fare_id BIGINT UNSIGNED NULL,
  idempotency_key CHAR(36) NULL,
  request_hash CHAR(64) NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bookings_reference (booking_reference),
  UNIQUE KEY uq_bookings_idempotency_key (idempotency_key),
  KEY idx_bookings_status_date (booking_status, travel_date),
  CONSTRAINT fk_bookings_schedule FOREIGN KEY (flight_schedule_id) REFERENCES flight_schedules (id),
  CONSTRAINT fk_bookings_offer FOREIGN KEY (flight_offer_id) REFERENCES flight_offers (id),
  CONSTRAINT fk_bookings_fare FOREIGN KEY (fare_id) REFERENCES fares (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS passengers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  first_name VARCHAR(180) NOT NULL,
  last_name VARCHAR(180) NOT NULL DEFAULT '',
  passenger_type ENUM('ADULT','CHILD','INFANT') NOT NULL DEFAULT 'ADULT',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id), KEY idx_passengers_booking (booking_id),
  CONSTRAINT fk_passengers_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS demo_payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  provider VARCHAR(40) NOT NULL DEFAULT 'demo',
  payment_status ENUM('PENDING','SUCCESS','FAILED') NOT NULL DEFAULT 'PENDING',
  transaction_reference VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id), UNIQUE KEY uq_demo_payments_booking (booking_id),
  KEY idx_demo_payments_status (payment_status),
  CONSTRAINT fk_demo_payments_booking FOREIGN KEY (booking_id) REFERENCES bookings (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
