-- =========================================================
-- ArkilaHub database (MySQL / MariaDB)
-- Follows the ERD in SRS 6.3: Users, Vehicles, Bookings,
-- Agreement, Payments, Maintenance, Incident.
-- Columns marked "added" are not drawn in the ERD but are
-- needed by the functional requirements listed next to them.
--
-- Run this whole file once (phpMyAdmin > Import, or
--   mysql -u root -p < database/arkilahub.sql).
-- Then, for demo bookings and payments: cd backend && npm run seed
-- =========================================================

DROP DATABASE IF EXISTS arkila;
CREATE DATABASE arkila CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE arkila;

-- ---------------------------------------------------------
-- Users  (FR-ACC-01 to FR-ACC-08)
-- ---------------------------------------------------------
CREATE TABLE Users (
  user_id          INT AUTO_INCREMENT PRIMARY KEY,
  first_name       VARCHAR(80)  NOT NULL,                       -- added: register form has first/last name
  last_name        VARCHAR(80)  NOT NULL,                       -- added
  full_name        VARCHAR(161) AS (CONCAT(first_name, ' ', last_name)) STORED,
  email            VARCHAR(160) NOT NULL UNIQUE,
  password_hash    VARCHAR(255) NOT NULL,                       -- bcrypt (NFR-03)
  phone            VARCHAR(30)  NULL,
  license_no       VARCHAR(40)  NULL,
  license_expiry   DATE         NULL,                           -- added
  role             VARCHAR(20)  NOT NULL DEFAULT 'customer',    -- customer | staff | admin
  is_active        TINYINT(1)   NOT NULL DEFAULT 1,
  address_region   VARCHAR(120) NULL,                           -- added: PSGC address (FR-ACC-01)
  address_province VARCHAR(120) NULL,
  address_city     VARCHAR(120) NULL,
  address_barangay VARCHAR(120) NULL,
  address_street   VARCHAR(160) NULL,
  privacy_consent_at DATETIME   NULL,                           -- added: RA 10173 consent (NFR-06)
  failed_attempts  INT          NOT NULL DEFAULT 0,             -- added: lock after 5 (NFR-05)
  locked           TINYINT(1)   NOT NULL DEFAULT 0,
  reset_token_hash CHAR(64)     NULL,                           -- added: reset link (FR-ACC-07)
  reset_expires    DATETIME     NULL,
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_users_role CHECK (role IN ('customer', 'staff', 'admin'))
) ENGINE = InnoDB;

-- ---------------------------------------------------------
-- Vehicles  (FR-FLT-01 to FR-FLT-05)
-- ---------------------------------------------------------
CREATE TABLE Vehicles (
  vehicle_id       INT AUTO_INCREMENT PRIMARY KEY,
  plate_no         VARCHAR(20)   NOT NULL UNIQUE,
  brand            VARCHAR(60)   NOT NULL,
  model            VARCHAR(60)   NOT NULL,
  type             VARCHAR(40)   NOT NULL,
  daily_rate       DECIMAL(10,2) NOT NULL,
  status           VARCHAR(30)   NOT NULL DEFAULT 'Available',  -- Available | Reserved | Rented | Under Maintenance | Unavailable
  year             INT           NULL,
  seats            INT           NOT NULL,
  transmission     VARCHAR(20)   NOT NULL,
  fuel_type        VARCHAR(20)   NOT NULL,
  photo_url        VARCHAR(255)  NULL,                          -- cover photo
  photos           TEXT          NULL,                          -- added: all photos as a JSON list, cover first (FR-FLT-01)
  security_deposit DECIMAL(10,2) NOT NULL,
  late_fee         DECIMAL(10,2) NOT NULL,                      -- per hour
  km_limit         INT           NOT NULL DEFAULT 200,          -- added
  rating           DECIMAL(3,1)  NULL,                          -- added: shown on Car Details
  reviews          INT           NOT NULL DEFAULT 0,            -- added
  is_removed       TINYINT(1)    NOT NULL DEFAULT 0,            -- added: removed vehicles keep their rental history
  CONSTRAINT chk_vehicle_status CHECK (status IN ('Available','Reserved','Rented','Under Maintenance','Unavailable'))
) ENGINE = InnoDB;

-- ---------------------------------------------------------
-- Bookings  (FR-BKG-01 to FR-BKG-08)
-- ---------------------------------------------------------
CREATE TABLE Bookings (
  booking_id          INT AUTO_INCREMENT PRIMARY KEY,
  ref                 VARCHAR(20)   NULL UNIQUE,                -- added: BK-YYYY-00001 (FR-BKG-04)
  pickup_date         DATETIME      NOT NULL,
  dropoff_date        DATETIME      NOT NULL,                   -- the return date and time
  status              VARCHAR(20)   NOT NULL,                   -- Approved | Declined | Cancelled | Ongoing | Completed
  Users_user_id       INT           NOT NULL,
  Vehicles_vehicle_id INT           NOT NULL,
  total_fee           DECIMAL(10,2) NOT NULL,                   -- days x daily rate (FR-PAY-02)
  pickup_location     VARCHAR(160)  NULL,                       -- added
  dropoff_location    VARCHAR(160)  NULL,                       -- added
  passengers          INT           NOT NULL DEFAULT 1,         -- added
  notes               TEXT          NULL,                       -- added: special request
  driver_full_name    VARCHAR(160)  NULL,                       -- added: driver information on the booking form
  driver_phone        VARCHAR(30)   NULL,
  driver_address      VARCHAR(255)  NULL,
  driver_license_no   VARCHAR(40)   NULL,
  driver_license_expiry DATE        NULL,
  daily_rate          DECIMAL(10,2) NOT NULL,                   -- added: rate at the time of booking
  days                INT           NOT NULL,                   -- added
  deposit             DECIMAL(10,2) NOT NULL,                   -- added
  paid_amount         DECIMAL(10,2) NOT NULL DEFAULT 0,         -- added
  payment_status      VARCHAR(20)   NOT NULL DEFAULT 'Unpaid',  -- added: Paid | Unpaid
  created_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  approved_at         DATETIME      NULL,                       -- added: 24 hour payment window (FR-BKG-06)
  decline_reason      VARCHAR(255)  NULL,                       -- added (FR-BKG-04)
  cancel_reason       VARCHAR(255)  NULL,                       -- added (FR-BKG-08)
  extension_log       TEXT          NULL,                       -- added: extension requests as JSON (FR-BKG-07)
  INDEX idx_bookings_vehicle_dates (Vehicles_vehicle_id, pickup_date, dropoff_date),
  CONSTRAINT fk_Bookings_Users    FOREIGN KEY (Users_user_id)       REFERENCES Users (user_id),
  CONSTRAINT fk_Bookings_Vehicles FOREIGN KEY (Vehicles_vehicle_id) REFERENCES Vehicles (vehicle_id),
  CONSTRAINT chk_booking_status CHECK (status IN ('Approved','Declined','Cancelled','Ongoing','Completed'))
) ENGINE = InnoDB;

-- ---------------------------------------------------------
-- Agreement = rental agreement + invoice  (FR-PAY-01, FR-PAY-05 to FR-PAY-09)
-- One per approved booking.
-- ---------------------------------------------------------
CREATE TABLE Agreement (
  agreement_id        INT AUTO_INCREMENT PRIMARY KEY,
  agreement_no        VARCHAR(20)   NULL UNIQUE,                -- added: RA-YYYY-00001 (FR-PAY-01)
  invoice_no          VARCHAR(20)   NULL UNIQUE,                -- INV-YYYY-00001, made on return (FR-PAY-09)
  total_fee           DECIMAL(10,2) NOT NULL,
  security_deposit    DECIMAL(10,2) NOT NULL,
  fuel_out            INT           NULL,                       -- eighths of a tank, 0-8
  mileage_out         INT           NULL,
  fuel_in             INT           NULL,
  mileage_in          INT           NULL,
  condition_notes     VARCHAR(255)  NULL,                       -- condition at pick-up
  status              VARCHAR(20)   NOT NULL DEFAULT 'Reserved',-- rental status: Reserved | Ongoing | Returned | Overdue | Completed (FR-PAY-08)
  pickup              TIMESTAMP     NULL DEFAULT NULL,
  dropoff             TIMESTAMP     NULL DEFAULT NULL,
  Bookings_booking_id INT           NOT NULL UNIQUE,
  late_fee            DECIMAL(10,2) NOT NULL DEFAULT 0,
  fuel_charge         DECIMAL(10,2) NOT NULL DEFAULT 0,
  damage_charge       DECIMAL(10,2) NOT NULL DEFAULT 0,
  refund_amount       DECIMAL(10,2) NOT NULL DEFAULT 0,
  condition_notes_in  VARCHAR(255)  NULL,                       -- condition at return (the 2nd condition_notes in the ERD)
  damages             VARCHAR(255)  NULL,                       -- added: damage description (FR-PAY-06)
  late_hours          INT           NOT NULL DEFAULT 0,         -- added
  missing_fuel        INT           NOT NULL DEFAULT 0,         -- added
  unpaid_fee          DECIMAL(10,2) NOT NULL DEFAULT 0,         -- added: rental fee still owed at return, taken from the deposit
  balance_due         DECIMAL(10,2) NOT NULL DEFAULT 0,         -- added (FR-PAY-07)
  needs_maintenance   TINYINT(1)    NOT NULL DEFAULT 0,         -- added
  pickup_staff        VARCHAR(160)  NULL,                       -- added
  return_staff        VARCHAR(160)  NULL,                       -- added
  created_at          DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_Agreement_Bookings FOREIGN KEY (Bookings_booking_id) REFERENCES Bookings (booking_id),
  CONSTRAINT chk_rental_status CHECK (status IN ('Reserved','Ongoing','Returned','Overdue','Completed','Cancelled'))
) ENGINE = InnoDB;

-- ---------------------------------------------------------
-- Payments  (FR-PAY-03, FR-PAY-04, FR-PAY-07, FR-PAY-10)
-- ---------------------------------------------------------
CREATE TABLE Payments (
  payment_id             INT AUTO_INCREMENT PRIMARY KEY,
  amount                 DECIMAL(10,2) NOT NULL,
  type                   VARCHAR(40)   NOT NULL,                -- Rental Fee | Security Deposit | Extension Fee | Balance Payment | Deposit Refund
  method                 VARCHAR(20)   NOT NULL,                -- GCash | Maya | Card | Cash
  paid_on                DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  receipt_no             VARCHAR(20)   NULL UNIQUE,             -- OR-YYYY-00001 (FR-PAY-09)
  status                 VARCHAR(20)   NOT NULL DEFAULT 'Paid', -- Paid | Failed
  Agreement_agreement_id INT           NOT NULL,
  recorded_by            VARCHAR(160)  NULL,                    -- added: staff name for cash
  paymongo_payment_id    VARCHAR(80)   NULL,                    -- added: PayMongo reference, stops double recording
  INDEX idx_payments_paymongo (paymongo_payment_id),
  CONSTRAINT fk_Payments_Agreement FOREIGN KEY (Agreement_agreement_id) REFERENCES Agreement (agreement_id)
) ENGINE = InnoDB;

-- ---------------------------------------------------------
-- Maintenance  (FR-FLT-04, FR-RPT-03)
-- ---------------------------------------------------------
CREATE TABLE Maintenance (
  maintenance_id      INT AUTO_INCREMENT PRIMARY KEY,
  description         VARCHAR(255)  NOT NULL,
  cost                DECIMAL(10,2) NOT NULL,
  service_date        DATETIME      NOT NULL,
  Vehicles_vehicle_id INT           NOT NULL,
  done                TINYINT(1)    NOT NULL DEFAULT 0,         -- added: 0 = still under maintenance
  recorded_by         VARCHAR(160)  NULL,                       -- added
  CONSTRAINT fk_Maintenance_Vehicles FOREIGN KEY (Vehicles_vehicle_id) REFERENCES Vehicles (vehicle_id)
) ENGINE = InnoDB;

-- ---------------------------------------------------------
-- Incident  (FR-RPT-04)
-- ---------------------------------------------------------
CREATE TABLE Incident (
  incident_id            INT AUTO_INCREMENT PRIMARY KEY,
  description            VARCHAR(255)  NOT NULL,
  estimated_cost         DECIMAL(10,2) NOT NULL DEFAULT 0,
  incident_date          DATETIME      NOT NULL,
  Agreement_agreement_id INT           NULL,                    -- empty when the incident is not tied to a rental
  Vehicles_vehicle_id    INT           NOT NULL,                -- added: FR-RPT-04 records the vehicle
  reported_by            VARCHAR(160)  NULL,                    -- added
  reported_by_id         INT           NULL,                    -- added
  CONSTRAINT fk_Incident_Agreement FOREIGN KEY (Agreement_agreement_id) REFERENCES Agreement (agreement_id),
  CONSTRAINT fk_Incident_Vehicles  FOREIGN KEY (Vehicles_vehicle_id)    REFERENCES Vehicles (vehicle_id),
  CONSTRAINT fk_Incident_Users     FOREIGN KEY (reported_by_id)         REFERENCES Users (user_id)
) ENGINE = InnoDB;

-- ---------------------------------------------------------
-- Pre-set admin accounts (FR-ACC-02). Password: password123  (bcrypt hash)
-- Change these passwords after the first log in.
-- ---------------------------------------------------------
INSERT INTO Users (first_name, last_name, email, password_hash, phone, role) VALUES
('MJ',       'Pepito',  'admin@arkilahub.ph', '$2b$10$oDU9nmhl7vzhHyqWWHx85ejMOvD7C/8vpBv4BtzLbfJtcUAIWQt76', '0917 000 0000', 'admin'),
('ArkilaHub','Owner',   'owner@arkilahub.ph', '$2b$10$oDU9nmhl7vzhHyqWWHx85ejMOvD7C/8vpBv4BtzLbfJtcUAIWQt76', '0917 000 0001', 'admin');

-- ---------------------------------------------------------
-- Fleet
-- ---------------------------------------------------------
INSERT INTO Vehicles (plate_no, brand, model, type, year, seats, transmission, fuel_type, daily_rate, security_deposit, late_fee, km_limit, status, photo_url, rating, reviews) VALUES
('NBC 1234', 'Toyota',     'Wigo',     'Compact Hatchback', 2023, 5,  'Automatic', 'Gasoline', 1500, 3000, 150, 150, 'Available',         'images/cars/car-hatchback.png', 4.9, 265),
('NDA 5521', 'Mitsubishi', 'Mirage',   'Compact Hatchback', 2022, 5,  'Manual',    'Gasoline', 1400, 3000, 150, 150, 'Available',         'images/cars/car-hatchback.png', 4.7, 182),
('NEF 7781', 'Toyota',     'Vios',     'Sedan',             2023, 5,  'Automatic', 'Gasoline', 1800, 4000, 200, 200, 'Available',         'images/cars/car-sedan.svg',     4.8, 311),
('NGH 3302', 'Honda',      'City',     'Sedan',             2024, 5,  'Automatic', 'Gasoline', 2000, 4000, 200, 200, 'Available',         'images/cars/car-sedan.svg',     4.9, 148),
('NIJ 9045', 'Mitsubishi', 'Xpander',  'MPV',               2023, 7,  'Automatic', 'Gasoline', 2500, 5000, 250, 200, 'Available',         'images/cars/car-mpv.svg',       4.8, 203),
('NKL 6610', 'Toyota',     'Innova',   'MPV',               2021, 8,  'Manual',    'Diesel',   2800, 5000, 250, 250, 'Under Maintenance', 'images/cars/car-mpv.svg',       4.6, 97),
('NMN 2218', 'Toyota',     'Hiace',    'Van',               2022, 12, 'Manual',    'Diesel',   3500, 7000, 350, 300, 'Available',         'images/cars/car-van.svg',       4.7, 76),
('NOP 4471', 'Toyota',     'Fortuner', 'SUV',               2024, 7,  'Automatic', 'Diesel',   3800, 8000, 400, 250, 'Available',         'images/cars/car-suv.svg',       4.9, 129),
('NQR 8893', 'Nissan',     'Terra',    'SUV',               2023, 7,  'Automatic', 'Diesel',   3600, 8000, 400, 250, 'Available',         'images/cars/car-suv.svg',       4.8, 88),
('NST 1029', 'Hyundai',    'Accent',   'Sedan',             2020, 5,  'Manual',    'Gasoline', 1700, 4000, 200, 200, 'Unavailable',       'images/cars/car-sedan.svg',     4.5, 54);

INSERT INTO Maintenance (description, cost, service_date, Vehicles_vehicle_id, done, recorded_by) VALUES
('Transmission check and clutch replacement', 12500, NOW() - INTERVAL 1 DAY, 6, 0, 'MJ Pepito');
