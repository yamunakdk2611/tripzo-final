-- Bus details: the stops along each route. Every statement is CREATE TABLE IF NOT EXISTS, so it is
-- safe to run repeatedly. New columns on existing tables are added by scripts/migrate.js:
--   bus_operators.luggage_policy, bus_operators.cancellation_policy
--   buses.vehicle_category ('bus' or 'jeep')
--   bus_bookings.boarding_point, bus_bookings.dropping_point (the stops the traveller chose, copied at booking)

CREATE TABLE IF NOT EXISTS bus_route_stops (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  route_id BIGINT UNSIGNED NOT NULL,
  stop_order SMALLINT UNSIGNED NOT NULL,
  stop_name VARCHAR(180) NOT NULL,
  stop_type ENUM('boarding','dropping','both','rest') NOT NULL DEFAULT 'both',
  minutes_from_departure SMALLINT UNSIGNED NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bus_route_stops_order (route_id, stop_order),
  CONSTRAINT fk_bus_route_stops_route FOREIGN KEY (route_id) REFERENCES bus_routes (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
