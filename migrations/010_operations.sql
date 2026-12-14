-- 010: operations platform — driver and provider accounts, on-demand taxi dispatch, a payment ledger with
-- refunds, support tickets, notifications and ratings.
-- Additive and safe to run repeatedly: CREATE TABLE IF NOT EXISTS only. Column and enum changes on existing
-- tables (users.role, taxi_drivers, taxi_bookings, payment statuses, provider links) are applied by
-- scripts/migrate.js with existence checks; no existing row is changed or removed.

-- A business account (bus/jeep operator or accommodation) owned by one user with role 'provider'.
-- It manages only the operators and hotels linked to it through bus_operators.provider_id / hotels.provider_id.
CREATE TABLE IF NOT EXISTS service_providers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  business_name VARCHAR(180) NOT NULL,
  provider_type ENUM('bus_operator','hotel') NOT NULL,
  contact_phone VARCHAR(30) NOT NULL,
  contact_email VARCHAR(254) NOT NULL,
  address VARCHAR(255) NULL,
  registration_number VARCHAR(80) NULL,
  description VARCHAR(1000) NULL,
  approval_status ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
  review_note VARCHAR(500) NULL,
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_service_providers_user (user_id),
  KEY idx_service_providers_status (approval_status, created_at),
  CONSTRAINT fk_service_providers_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_service_providers_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Files a driver submits for approval. The file itself lives outside public/ (storage/uploads/driver-documents)
-- under a random name; only the driver and administrators can download it through the API.
CREATE TABLE IF NOT EXISTS driver_documents (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  driver_id BIGINT UNSIGNED NOT NULL,
  document_type ENUM('driving_license','vehicle_registration','insurance','identity','vehicle_photo','other') NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(80) NOT NULL,
  mime_type VARCHAR(60) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  review_status ENUM('submitted','accepted','rejected') NOT NULL DEFAULT 'submitted',
  review_note VARCHAR(500) NULL,
  uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_driver_documents_stored_name (stored_name),
  KEY idx_driver_documents_driver (driver_id, uploaded_at),
  CONSTRAINT fk_driver_documents_driver FOREIGN KEY (driver_id) REFERENCES taxi_drivers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every time automatic matching offers a ride to a driver. A driver is offered a ride at most once, so a
-- rejected or expired offer is never repeated to the same driver.
CREATE TABLE IF NOT EXISTS taxi_ride_offers (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  driver_id BIGINT UNSIGNED NOT NULL,
  offer_status ENUM('offered','accepted','rejected','expired','withdrawn') NOT NULL DEFAULT 'offered',
  pickup_distance_km DECIMAL(8,2) NULL,
  offered_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  responded_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_taxi_ride_offers_booking_driver (booking_id, driver_id),
  KEY idx_taxi_ride_offers_driver (driver_id, offer_status),
  CONSTRAINT fk_taxi_ride_offers_booking FOREIGN KEY (booking_id) REFERENCES taxi_bookings (id) ON DELETE CASCADE,
  CONSTRAINT fk_taxi_ride_offers_driver FOREIGN KEY (driver_id) REFERENCES taxi_drivers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The ride's status history: who moved it to which status, and when.
CREATE TABLE IF NOT EXISTS taxi_ride_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(30) NOT NULL,
  actor_type ENUM('customer','driver','admin','system') NOT NULL,
  actor_id BIGINT UNSIGNED NULL,
  note VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_taxi_ride_events_booking (booking_id, id),
  CONSTRAINT fk_taxi_ride_events_booking FOREIGN KEY (booking_id) REFERENCES taxi_bookings (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Every simulated, sandbox or cash payment attempt and every refund, across all services. demo_payments and
-- service_payments keep holding each booking's current payment; this table keeps the full history.
-- No real money moves: providers are 'simulated', the eSewa/Khalti sandboxes, or cash recorded by a driver.
CREATE TABLE IF NOT EXISTS payment_transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  transaction_reference VARCHAR(40) NOT NULL,
  booking_type ENUM('flight','hotel','taxi','bus') NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  booking_reference VARCHAR(40) NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  transaction_type ENUM('payment','refund') NOT NULL DEFAULT 'payment',
  provider VARCHAR(40) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  status ENUM('PENDING','SUCCESS','FAILED','CANCELLED','REFUND_PENDING','REFUNDED') NOT NULL DEFAULT 'PENDING',
  gateway_reference VARCHAR(255) NULL,
  failure_reason VARCHAR(255) NULL,
  related_transaction_id BIGINT UNSIGNED NULL,
  completed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payment_transactions_reference (transaction_reference),
  KEY idx_payment_transactions_booking (booking_type, booking_id, id),
  KEY idx_payment_transactions_user (user_id, created_at),
  KEY idx_payment_transactions_status (status, created_at),
  KEY idx_payment_transactions_gateway (provider, gateway_reference),
  CONSTRAINT fk_payment_transactions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_payment_transactions_related FOREIGN KEY (related_transaction_id) REFERENCES payment_transactions (id),
  CONSTRAINT chk_payment_transactions_amount CHECK (amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- A refund owed after a paid booking is cancelled. Refunds are simulated and need an administrator's decision.
CREATE TABLE IF NOT EXISTS refund_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  refund_reference VARCHAR(40) NOT NULL,
  booking_type ENUM('flight','hotel','taxi','bus') NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  booking_reference VARCHAR(40) NOT NULL,
  user_id BIGINT UNSIGNED NULL,
  payment_transaction_id BIGINT UNSIGNED NULL,
  paid_amount DECIMAL(12,2) NOT NULL,
  refund_amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  policy_note VARCHAR(500) NULL,
  requested_by ENUM('customer','provider','admin','system') NOT NULL DEFAULT 'customer',
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  admin_note VARCHAR(500) NULL,
  decided_by BIGINT UNSIGNED NULL,
  decided_at DATETIME NULL,
  refund_transaction_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refund_requests_reference (refund_reference),
  UNIQUE KEY uq_refund_requests_booking (booking_type, booking_id),
  KEY idx_refund_requests_status (status, created_at),
  CONSTRAINT fk_refund_requests_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_refund_requests_payment FOREIGN KEY (payment_transaction_id) REFERENCES payment_transactions (id),
  CONSTRAINT fk_refund_requests_refund FOREIGN KEY (refund_transaction_id) REFERENCES payment_transactions (id),
  CONSTRAINT fk_refund_requests_decider FOREIGN KEY (decided_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_refund_requests_amount CHECK (refund_amount >= 0 AND refund_amount <= paid_amount)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Complaints and support requests from customers, drivers and providers, optionally about one booking.
CREATE TABLE IF NOT EXISTS support_tickets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_reference VARCHAR(20) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  requester_role ENUM('customer','driver','provider') NOT NULL,
  category VARCHAR(40) NOT NULL,
  subject VARCHAR(180) NOT NULL,
  booking_type ENUM('flight','hotel','taxi','bus') NULL,
  booking_id BIGINT UNSIGNED NULL,
  booking_reference VARCHAR(40) NULL,
  status ENUM('open','in_progress','awaiting_user','resolved','closed') NOT NULL DEFAULT 'open',
  priority ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  assigned_admin_id BIGINT UNSIGNED NULL,
  resolution VARCHAR(1000) NULL,
  resolved_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_support_tickets_reference (ticket_reference),
  KEY idx_support_tickets_user (user_id, created_at),
  KEY idx_support_tickets_queue (status, priority, created_at),
  KEY idx_support_tickets_booking (booking_type, booking_id),
  CONSTRAINT fk_support_tickets_user FOREIGN KEY (user_id) REFERENCES users (id),
  CONSTRAINT fk_support_tickets_assignee FOREIGN KEY (assigned_admin_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- The ticket thread: messages, internal staff notes (never shown to the requester) and status/assignment history.
CREATE TABLE IF NOT EXISTS support_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_id BIGINT UNSIGNED NOT NULL,
  author_user_id BIGINT UNSIGNED NULL,
  author_role ENUM('customer','driver','provider','admin','system') NOT NULL,
  message_type ENUM('message','internal_note','status_change','assignment') NOT NULL DEFAULT 'message',
  body TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_support_messages_ticket (ticket_id, id),
  CONSTRAINT fk_support_messages_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets (id) ON DELETE CASCADE,
  CONSTRAINT fk_support_messages_author FOREIGN KEY (author_user_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Evidence attached to a ticket. Stored outside public/ (storage/uploads/support) under a random name.
CREATE TABLE IF NOT EXISTS support_attachments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ticket_id BIGINT UNSIGNED NOT NULL,
  message_id BIGINT UNSIGNED NULL,
  uploaded_by BIGINT UNSIGNED NULL,
  original_name VARCHAR(255) NOT NULL,
  stored_name VARCHAR(80) NOT NULL,
  mime_type VARCHAR(60) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_support_attachments_stored_name (stored_name),
  KEY idx_support_attachments_ticket (ticket_id, id),
  CONSTRAINT fk_support_attachments_ticket FOREIGN KEY (ticket_id) REFERENCES support_tickets (id) ON DELETE CASCADE,
  CONSTRAINT fk_support_attachments_message FOREIGN KEY (message_id) REFERENCES support_messages (id) ON DELETE SET NULL,
  CONSTRAINT fk_support_attachments_uploader FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- In-app notifications about booking, ride, payment, refund, approval and support changes.
CREATE TABLE IF NOT EXISTS notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  category VARCHAR(40) NOT NULL,
  title VARCHAR(180) NOT NULL,
  body VARCHAR(500) NULL,
  link_url VARCHAR(255) NULL,
  read_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notifications_user (user_id, read_at, id),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One rating per completed booking, by the customer who made it.
CREATE TABLE IF NOT EXISTS service_ratings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  booking_type ENUM('flight','hotel','taxi','bus') NOT NULL,
  booking_id BIGINT UNSIGNED NOT NULL,
  booking_reference VARCHAR(40) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  comment VARCHAR(1000) NULL,
  driver_id BIGINT UNSIGNED NULL,
  hotel_id BIGINT UNSIGNED NULL,
  bus_operator_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_service_ratings_booking (booking_type, booking_id),
  KEY idx_service_ratings_driver (driver_id),
  KEY idx_service_ratings_hotel (hotel_id),
  KEY idx_service_ratings_operator (bus_operator_id),
  CONSTRAINT fk_service_ratings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_service_ratings_driver FOREIGN KEY (driver_id) REFERENCES taxi_drivers (id) ON DELETE SET NULL,
  CONSTRAINT fk_service_ratings_hotel FOREIGN KEY (hotel_id) REFERENCES hotels (id) ON DELETE SET NULL,
  CONSTRAINT fk_service_ratings_operator FOREIGN KEY (bus_operator_id) REFERENCES bus_operators (id) ON DELETE SET NULL,
  CONSTRAINT chk_service_ratings_value CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
