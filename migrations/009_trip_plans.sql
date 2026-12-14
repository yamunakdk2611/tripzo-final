-- Trip plans saved from the AI trip planner (Phase 4).
-- Additive and safe to run repeatedly: CREATE TABLE IF NOT EXISTS only; no existing table or row is changed.
-- A plan always belongs to one customer account (planning without an account is allowed, saving is not).
-- `itinerary` holds the day-by-day plan as JSON; its prices and travel times are AI estimates unless they
-- point at Tripzo inventory, which the planner re-reads from the live tables whenever a plan is opened.
-- `public_id` is the random id used in URLs, so the numeric id never appears in links.

CREATE TABLE IF NOT EXISTS trip_plans (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(24) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(160) NOT NULL,
  origin VARCHAR(100) NOT NULL,
  destination VARCHAR(100) NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  day_count TINYINT UNSIGNED NOT NULL,
  travelers TINYINT UNSIGNED NOT NULL,
  budget_amount DECIMAL(12,2) NULL,
  currency CHAR(3) NOT NULL,
  estimated_total DECIMAL(14,2) NULL,
  preferences JSON NOT NULL,
  itinerary JSON NOT NULL,
  ai_model VARCHAR(80) NULL,
  generated_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_trip_plans_public_id (public_id),
  KEY idx_trip_plans_user_updated (user_id, updated_at),
  CONSTRAINT fk_trip_plans_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
