-- 011: editable, page-specific promotional banners.
-- Uploaded images remain in storage/uploads/banners; the database stores their public API paths.

CREATE TABLE IF NOT EXISTS page_banners (
  id INT NOT NULL AUTO_INCREMENT,
  page_key VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  subtitle TEXT NULL,
  background_image VARCHAR(500) NOT NULL,
  foreground_image VARCHAR(500) NULL,
  background_image_credit VARCHAR(255) NULL,
  background_image_source_url VARCHAR(1000) NULL,
  button_text VARCHAR(100) NULL,
  button_link VARCHAR(500) NULL,
  secondary_button_text VARCHAR(100) NULL,
  secondary_button_link VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  display_order INT NOT NULL DEFAULT 0,
  start_at DATETIME NULL,
  end_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_page_banners_page_key (page_key),
  KEY idx_page_banners_active (is_active),
  KEY idx_page_banners_schedule (is_active, start_at, end_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
