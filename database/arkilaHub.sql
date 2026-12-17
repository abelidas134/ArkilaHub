DROP DATABASE IF EXISTS arkila;
CREATE DATABASE arkila CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE arkila;

CREATE TABLE users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  first_name VARCHAR(80) NOT NULL,
  last_name VARCHAR(80) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(30),
  password_hash VARCHAR(255) NOT NULL,
  license_no VARCHAR(40),
  license_expiry DATE,
  address_region VARCHAR(80),
  address_province VARCHAR(80),
  address_city VARCHAR(80),
  address_barangay VARCHAR(80),
  address_street VARCHAR(160),
  role VARCHAR(20) NOT NULL DEFAULT 'customer',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  failed_attempts INT NOT NULL DEFAULT 0,
  locked TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE vehicles (
  vehicle_id INT AUTO_INCREMENT PRIMARY KEY,
  plate_no VARCHAR(20) NOT NULL UNIQUE,
  brand VARCHAR(60) NOT NULL,
  model VARCHAR(60) NOT NULL,
  type VARCHAR(40) NOT NULL,
  year INT,
  seats INT NOT NULL,
  transmission VARCHAR(20) NOT NULL,
  fuel_type VARCHAR(20) NOT NULL,
  daily_rate DECIMAL(10,2) NOT NULL,
  security_deposit DECIMAL(10,2) NOT NULL,
  late_fee DECIMAL(10,2) NOT NULL,
  km_limit INT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Available',
  photo_url VARCHAR(255),
  rating DECIMAL(3,1) NULL,
  reviews INT NOT NULL DEFAULT 0
);

CREATE TABLE bookings (
  booking_id INT AUTO_INCREMENT PRIMARY KEY,
  ref VARCHAR(30) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  vehicle_id INT NOT NULL,
  pickup_location VARCHAR(160),
  dropoff_location VARCHAR(160),
  pickup_date DATETIME NOT NULL,
  return_date DATETIME NOT NULL,
  passengers INT NOT NULL DEFAULT 1,
  notes TEXT,
  driver_full_name VARCHAR(160),
  driver_phone VARCHAR(30),
  driver_address VARCHAR(255),
  driver_license_no VARCHAR(40),
  driver_license_expiry DATE,
  status VARCHAR(20) NOT NULL,
  rental_status VARCHAR(20),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'Unpaid',
  daily_rate DECIMAL(10,2) NOT NULL,
  days INT NOT NULL,
  total_fee DECIMAL(10,2) NOT NULL,
  deposit DECIMAL(10,2) NOT NULL,
  paid_amount DECIMAL(10,2) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  approved_at DATETIME,
  decline_reason VARCHAR(255),
  cancel_reason VARCHAR(255),
  agreement_no VARCHAR(30),
  invoice_no VARCHAR(30),
  pickup_record LONGTEXT,
  return_record LONGTEXT,
  charges LONGTEXT,
  extensions LONGTEXT
);

CREATE TABLE payments (
  payment_id INT AUTO_INCREMENT PRIMARY KEY,
  booking_id INT NOT NULL,
  receipt_no VARCHAR(30),
  type VARCHAR(40) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  method VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Paid',
  paid_on DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  recorded_by VARCHAR(160)
);

CREATE TABLE maintenance (
  maintenance_id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL,
  service_date DATETIME NOT NULL,
  description TEXT NOT NULL,
  cost DECIMAL(10,2) NOT NULL,
  done TINYINT(1) NOT NULL DEFAULT 0,
  recorded_by VARCHAR(160)
);

CREATE TABLE incidents (
  incident_id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL,
  booking_id INT NULL,
  incident_date DATETIME NOT NULL,
  description TEXT NOT NULL,
  estimated_cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  reported_by VARCHAR(160)
);

INSERT INTO users (first_name,last_name,email,phone,password_hash,license_no,license_expiry,address_region,address_province,address_city,address_barangay,address_street,role,is_active) VALUES
('Juan','Dela Cruz','juan@example.com','0917 123 4567','HASH_PLACEHOLDER','N01-23-456789','2027-12-31','NCR','Metro Manila','Quezon City','Commonwealth','12 Mabuhay St.','customer',1),
('Maria','Santos','maria@example.com','0918 765 4321','HASH_PLACEHOLDER','N02-19-112233','2026-06-30','Region VII','Cebu','Cebu City','Lahug','45 Gorordo Ave.','customer',1),
('Ana','Villanueva','staff@arkilahub.ph','0917 000 1111','HASH_PLACEHOLDER',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'staff',1),
('MJ','Pepito','admin@arkilahub.ph','0917 000 0000','HASH_PLACEHOLDER',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'admin',1);

INSERT INTO vehicles (plate_no,brand,model,type,year,seats,transmission,fuel_type,daily_rate,security_deposit,late_fee,km_limit,status,photo_url,rating,reviews) VALUES
('NBC 1234','Toyota','Wigo','Compact Hatchback',2023,5,'Automatic','Gasoline',1500,3000,150,150,'Available','images/cars/car-hatchback.png',4.9,265),
('NDA 5521','Mitsubishi','Mirage','Compact Hatchback',2022,5,'Manual','Gasoline',1400,3000,150,150,'Available','images/cars/car-hatchback.png',4.7,182),
('NEF 7781','Toyota','Vios','Sedan',2023,5,'Automatic','Gasoline',1800,4000,200,200,'Available','images/cars/car-sedan.svg',4.8,311),
('NGH 3302','Honda','City','Sedan',2024,5,'Automatic','Gasoline',2000,4000,200,200,'Available','images/cars/car-sedan.svg',4.9,148),
('NIJ 9045','Mitsubishi','Xpander','MPV',2023,7,'Automatic','Gasoline',2500,5000,250,200,'Available','images/cars/car-mpv.svg',4.8,203),
('NKL 6610','Toyota','Innova','MPV',2021,8,'Manual','Diesel',2800,5000,250,250,'Under Maintenance','images/cars/car-mpv.svg',4.6,97),
('NMN 2218','Toyota','Hiace','Van',2022,12,'Manual','Diesel',3500,7000,350,300,'Available','images/cars/car-van.svg',4.7,76),
('NOP 4471','Toyota','Fortuner','SUV',2024,7,'Automatic','Diesel',3800,8000,400,250,'Available','images/cars/car-suv.svg',4.9,129),
('NQR 8893','Nissan','Terra','SUV',2023,7,'Automatic','Diesel',3600,8000,400,250,'Available','images/cars/car-suv.svg',4.8,88),
('NST 1029','Hyundai','Accent','Sedan',2020,5,'Manual','Gasoline',1700,4000,200,200,'Unavailable','images/cars/car-sedan.svg',4.5,54);

USE arkila;
UPDATE users SET password_hash = 'password123';