USE arkila;

ALTER TABLE Users ADD COLUMN username VARCHAR(45) NOT NULL UNIQUE AFTER full_name;
ALTER TABLE Users ADD UNIQUE (email);
ALTER TABLE Users MODIFY password_hash VARCHAR(255) NOT NULL;
ALTER TABLE Users MODIFY is_active TINYINT(1) DEFAULT 1;
ALTER TABLE Maintenance MODIFY description VARCHAR(255);
ALTER TABLE Incident MODIFY description VARCHAR(255);
ALTER TABLE Agreement MODIFY condition_notes VARCHAR(255);

INSERT INTO Vehicles (brand, model, type, daily_rate, status, seats, transmission, photo_url) VALUES
('Toyota','Wigo','Compact Hatchback',1500,'available',5,'Automatic','images/car.png'),
('Mitsubishi','Mirage','Compact Hatchback',1400,'available',5,'Manual','images/car.png'),
('Toyota','Vios','Sedan',1800,'available',5,'Automatic','images/car.png'),
('Honda','City','Sedan',2000,'available',5,'Automatic','images/car.png'),
('Mitsubishi','Xpander','MPV',2500,'available',7,'Automatic','images/car.png'),
('Toyota','Innova','MPV',2800,'available',8,'Manual','images/car.png'),
('Toyota','Hiace','Van',3500,'available',12,'Manual','images/car.png');

SELECT * FROM Vehicles;