-- Destinations shown on the homepage. Editorial reference content managed in admin (Site content → Destinations).
-- Additive and safe to run repeatedly: the table is CREATE TABLE IF NOT EXISTS and the starter rows use
-- INSERT IGNORE on the unique slug, so rows edited or deactivated in admin are never overwritten.
-- hotel_city, bus_city and airport_code link a destination to real inventory; the homepage only offers
-- hotels, buses or flights for a destination when matching active records exist.
-- Starter photos are from Wikimedia Commons under the licences named in image_credit. Each starter summary states
-- only what its source_url page says (UNESCO, Nepal Tourism Board, NTNC). best_time is left empty: the homepage
-- links the Nepal Tourism Board climate page instead of giving unsourced months.

CREATE TABLE IF NOT EXISTS destinations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  slug VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  region VARCHAR(120) NULL,
  summary VARCHAR(600) NOT NULL,
  source_url VARCHAR(1000) NULL,
  best_time VARCHAR(160) NULL,
  hotel_city VARCHAR(100) NULL,
  bus_city VARCHAR(100) NULL,
  airport_code CHAR(3) NULL,
  image_url VARCHAR(1000) NULL,
  image_alt VARCHAR(255) NULL,
  image_credit VARCHAR(255) NULL,
  image_source_url VARCHAR(1000) NULL,
  is_featured TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_destinations_slug (slug),
  KEY idx_destinations_listing (status, is_featured, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


INSERT IGNORE INTO destinations
  (slug, name, region, summary, source_url, best_time, hotel_city, bus_city, airport_code, image_url, image_alt, image_credit, image_source_url, is_featured, sort_order)
VALUES
  ('kathmandu', 'Kathmandu', 'Bagmati Province',
   'Nepal’s capital, in a valley inscribed by UNESCO as seven monument zones: the Durbar Squares of Kathmandu (Hanuman Dhoka), Patan and Bhaktapur, the stupas of Swayambhu and Boudhanath, and the temples of Pashupati and Changu Narayan.',
   'https://whc.unesco.org/en/list/121/', NULL, 'Kathmandu', 'Kathmandu', 'KTM',
   '/images/destinations/kathmandu.jpg', 'Boudhanath Stupa in Kathmandu with prayer flags',
   'Bernard Gagnon · CC BY-SA 4.0 · Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Boudhanath_stupa,_Kathmandu_01.jpg', 1, 10),
  ('pokhara', 'Pokhara', 'Gandaki Province',
   'A lakeside city on Phewa Lake and the gateway to the Annapurna region.',
   'https://ntb.gov.np/pokhara', NULL, 'Pokhara', 'Pokhara', 'PKR',
   '/images/destinations/pokhara.jpg', 'Boats on Phewa Lake in Pokhara',
   'Jean-Marie Hullot · CC BY 2.0 · Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Phewa_Lake_in_Pokhara_(15715573565).jpg', 1, 20),
  ('chitwan', 'Chitwan', 'Bagmati Province',
   'Nepal’s first national park, established in 1973 and a UNESCO World Heritage Site since 1984. It holds the world’s second-largest population of the greater one-horned rhinoceros and is prime habitat for the Bengal tiger.',
   'https://whc.unesco.org/en/list/284/', NULL, 'Chitwan', 'Chitwan', 'BHR',
   '/images/destinations/chitwan.jpg', 'A greater one-horned rhinoceros in Chitwan',
   'Aditya Pal · CC BY-SA 4.0 · Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Greater_one-horned_rhinoceros_at_Chitwan.jpg', 1, 30),
  ('lumbini', 'Lumbini', 'Lumbini Province',
   'The birthplace of the Lord Buddha and a UNESCO World Heritage Site, with the Maya Devi Temple, the Ashoka pillar whose inscription identifies the birthplace, and the excavated remains of ancient Buddhist monasteries and stupas.',
   'https://whc.unesco.org/en/list/666/', NULL, 'Lumbini', 'Lumbini', 'BWA',
   '/images/destinations/lumbini.jpg', 'The Maya Devi Temple and Ashoka Pillar in Lumbini',
   'Shadow Ayush · CC BY-SA 4.0 · Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Maya_Devi_Temple_and_Ashoka_Pillar,_Lumbini,_Rupandehi,_Nepal.jpg', 1, 40),
  ('everest-region', 'Everest region', 'Koshi Province',
   'Sagarmatha National Park, a UNESCO World Heritage Site since 1979, covers the Everest region of Solukhumbu, including Mount Everest, and is home to Sherpa communities.',
   'https://whc.unesco.org/en/list/120/', NULL, NULL, NULL, 'LUA',
   '/images/destinations/everest-region.jpg', 'Trekkers on a ridge with Everest, Lhotse and Ama Dablam behind',
   'Chandra Chakradhar · CC BY-SA 4.0 · Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Namche.jpg', 1, 50),
  ('annapurna', 'Annapurna', 'Gandaki Province',
   'The Annapurna Conservation Area is Nepal’s first conservation area and its largest protected area, covering 7,629 sq km. It is managed by the National Trust for Nature Conservation, which collects an entry fee from visiting trekkers.',
   'https://ntnc.org.np/project/annapurna-conservation-area-project-acap', NULL, NULL, NULL, 'PKR',
   '/images/destinations/annapurna.jpg', 'The south face of Annapurna I from Annapurna Base Camp',
   'Josep M. Gracia · CC BY-SA 4.0 · Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:ABC_-_South_face_of_Annapurna_I_from_Annapurna_Base_Camp,_Nepal,_2016.jpg', 1, 60),
  ('mustang', 'Mustang', 'Gandaki Province',
   'Upper Mustang, whose old capital is Lo Manthang, lies in the Himalayan rain shadow and is one of the few regions suitable for trekking even during the monsoon. Trekkers need a special permit to enter.',
   'https://ntb.gov.np/lo-manthang-monastery--mustang', NULL, 'Jomsom', 'Jomsom', 'JMO',
   '/images/destinations/mustang.jpg', 'Farmland and mountains in Mustang',
   'Safalphotos · CC BY-SA 4.0 · Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Lo_Manthang,_Upper_Mustang,_Nepal.jpg', 1, 70),
  ('nagarkot', 'Nagarkot', 'Bagmati Province',
   'A hill station 32 km from Kathmandu, known for sunrise and sunset views and panoramic views of the mountains.',
   'https://ntb.gov.np/nagarkot-sunrise-and-sunset', NULL, 'Nagarkot', 'Nagarkot', NULL,
   '/images/destinations/nagarkot.jpg', 'Sunrise over the hills at Nagarkot',
   'NSaad (WMF) · CC BY-SA 4.0 · Wikimedia Commons', 'https://commons.wikimedia.org/wiki/File:Sunrise_at_Nagarkot,_Nepal_4.jpg', 1, 80);
