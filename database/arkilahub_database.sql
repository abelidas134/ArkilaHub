SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0;
SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0;
SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

DROP SCHEMA IF EXISTS `arkila`;
CREATE SCHEMA IF NOT EXISTS `arkila` DEFAULT CHARACTER SET utf8;
USE `arkila`;

CREATE TABLE IF NOT EXISTS `Users` (
  `user_id` INT NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(45) NULL,
  `email` VARCHAR(45) NULL,
  `password_hash` VARCHAR(45) NULL,
  `phone` VARCHAR(45) NULL,
  `license_no` VARCHAR(45) NULL,
  `role` VARCHAR(45) NULL,
  `is_active` VARCHAR(45) NULL,
  `address` VARCHAR(255) NULL,
  PRIMARY KEY (`user_id`)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS `Vehicles` (
  `vehicle_id` INT NOT NULL AUTO_INCREMENT,
  `plate_no` VARCHAR(45) NULL,
  `brand` VARCHAR(45) NULL,
  `model` VARCHAR(45) NULL,
  `type` VARCHAR(45) NULL,
  `daily_rate` DECIMAL(10,2) NULL,
  `status` VARCHAR(45) NULL,
  `year` INT NULL,
  `seats` INT NULL,
  `transmission` VARCHAR(45) NULL,
  `fuel_type` VARCHAR(45) NULL,
  `photo_url` VARCHAR(255) NULL,
  `security_deposit` DECIMAL(10,2) NULL,
  `late_fee` DECIMAL(10,2) NULL,
  PRIMARY KEY (`vehicle_id`)
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS `Bookings` (
  `booking_id` INT NOT NULL AUTO_INCREMENT,
  `pickup_date` DATETIME NULL,
  `dropoff_date` DATETIME NULL,
  `status` VARCHAR(45) NULL,
  `Users_user_id` INT NOT NULL,
  `Vehicles_vehicle_id` INT NOT NULL,
  `total_fee` DECIMAL(10,2) NULL,
  PRIMARY KEY (`booking_id`),
  INDEX `fk_Bookings_Users_idx` (`Users_user_id` ASC),
  INDEX `fk_Bookings_Vehicles1_idx` (`Vehicles_vehicle_id` ASC),
  CONSTRAINT `fk_Bookings_Users`
    FOREIGN KEY (`Users_user_id`)
    REFERENCES `Users` (`user_id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION,
  CONSTRAINT `fk_Bookings_Vehicles1`
    FOREIGN KEY (`Vehicles_vehicle_id`)
    REFERENCES `Vehicles` (`vehicle_id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS `Maintenance` (
  `maintenance_id` INT NOT NULL AUTO_INCREMENT,
  `description` VARCHAR(45) NULL,
  `cost` DECIMAL(10,2) NULL,
  `service_date` DATETIME NULL,
  `Vehicles_vehicle_id` INT NULL,
  PRIMARY KEY (`maintenance_id`),
  INDEX `fk_Maintenance_Vehicles1_idx` (`Vehicles_vehicle_id` ASC),
  CONSTRAINT `fk_Maintenance_Vehicles1`
    FOREIGN KEY (`Vehicles_vehicle_id`)
    REFERENCES `Vehicles` (`vehicle_id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS `Agreement` (
  `agreement_id` INT NOT NULL AUTO_INCREMENT,
  `invoice_no` VARCHAR(45) NULL,
  `total_fee` DECIMAL(10,2) NULL,
  `security_deposit` DECIMAL(10,2) NULL,
  `fuel_out` INT NULL,
  `mileage_out` INT NULL,
  `fuel_in` INT NULL,
  `mileage_in` INT NULL,
  `condition_notes` VARCHAR(45) NULL,
  `status` VARCHAR(45) NULL,
  `pickup` TIMESTAMP NULL,
  `dropoff` TIMESTAMP NULL,
  `Bookings_booking_id` INT NOT NULL,
  `late_fee` DECIMAL(10,2) NULL,
  `fuel_charge` DECIMAL(10,2) NULL,
  `damage_charge` DECIMAL(10,2) NULL,
  `refund_amount` DECIMAL(10,2) NULL,
  PRIMARY KEY (`agreement_id`),
  INDEX `fk_Agreement_Bookings1_idx` (`Bookings_booking_id` ASC),
  CONSTRAINT `fk_Agreement_Bookings1`
    FOREIGN KEY (`Bookings_booking_id`)
    REFERENCES `Bookings` (`booking_id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS `Payments` (
  `payment_id` INT NOT NULL AUTO_INCREMENT,
  `amount` DECIMAL(10,2) NULL,
  `type` VARCHAR(45) NULL,
  `method` VARCHAR(45) NULL,
  `paid_on` DATETIME NULL,
  `receipt_no` VARCHAR(45) NULL,
  `status` VARCHAR(45) NULL,
  `Agreement_agreement_id` INT NOT NULL,
  PRIMARY KEY (`payment_id`),
  INDEX `fk_Payments_Agreement1_idx` (`Agreement_agreement_id` ASC),
  CONSTRAINT `fk_Payments_Agreement1`
    FOREIGN KEY (`Agreement_agreement_id`)
    REFERENCES `Agreement` (`agreement_id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION
) ENGINE = InnoDB;

CREATE TABLE IF NOT EXISTS `Incident` (
  `incident_id` INT NOT NULL AUTO_INCREMENT,
  `description` VARCHAR(45) NULL,
  `estimated_cost` DECIMAL(10,2) NULL,
  `incident_date` DATETIME NULL,
  `Agreement_agreement_id` INT NOT NULL,
  PRIMARY KEY (`incident_id`),
  INDEX `fk_Incident_Agreement1_idx` (`Agreement_agreement_id` ASC),
  CONSTRAINT `fk_Incident_Agreement1`
    FOREIGN KEY (`Agreement_agreement_id`)
    REFERENCES `Agreement` (`agreement_id`)
    ON DELETE NO ACTION
    ON UPDATE NO ACTION
) ENGINE = InnoDB;

SET SQL_MODE=@OLD_SQL_MODE;
SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS;
SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS;

