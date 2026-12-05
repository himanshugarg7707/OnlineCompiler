-- Run statements separately. Each must fail; no row should be inserted.
USE smart_classroom_phase3_2510992793;

-- Primary key rejects duplicate; expected ERROR 1062
INSERT INTO Department VALUES (1,'Duplicate','DUP','Block X','dup@example.edu');

-- Foreign key rejects missing parent; expected ERROR 1452
INSERT INTO Enrollment VALUES (99,999,1,'2026-08-01',3,'2026-2027','Active');

-- Alternate key rejects duplicate enrollment; expected ERROR 1062
INSERT INTO Enrollment VALUES (99,1,1,'2026-08-01',3,'2026-2027','Active');

-- CHECK rejects nonpositive marks; expected ERROR 3819
INSERT INTO Assignment VALUES (99,1,1,'Invalid','Test','2026-11-20','2026-11-30 23:59:00',0,'Draft');

-- Calendar rejects wrong weekday; expected ERROR 3819
INSERT INTO Calendar_Date VALUES ('2026-11-25','Monday');