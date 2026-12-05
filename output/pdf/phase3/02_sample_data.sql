USE smart_classroom_phase3_2510992793;
INSERT INTO Department VALUES
(1,'Computer Science','CSE','Block A','cse@example.edu'),
(2,'Mathematics','MATH','Block B','math@example.edu');
INSERT INTO Student VALUES
(1,1,'Alankrit','Narang','alankrit@example.edu','9000000001','2007-03-15','2025-08-01',3,'3G9','Active'),
(2,1,'Riya','Sharma','riya@example.edu','9000000002','2007-05-20','2025-08-01',3,'3G9','Active');
INSERT INTO Faculty VALUES
(1,1,'Neha','Verma','neha@example.edu','9000000011','Professor','2020-07-01','Databases','Active'),
(2,2,'Amit','Rao','amit@example.edu','9000000012','Professor','2021-07-01','Discrete Mathematics','Active');
INSERT INTO Course VALUES
(1,1,'24CSE0209','Database Management System',4,3,'Core','Active'),
(2,2,'24MAT0201','Discrete Mathematics',3,3,'Core','Active');
INSERT INTO Enrollment VALUES
(1,1,1,'2026-08-01',3,'2026-2027','Active'),
(2,2,1,'2026-08-01',3,'2026-2027','Active'),
(3,1,2,'2026-08-01',3,'2026-2027','Active');
INSERT INTO Teaching_Assignment VALUES
(1,1,1,'2026-2027',3),(2,2,2,'2026-2027',3);
INSERT INTO Classroom VALUES
(1,'101','Block A',1,60,'Lecture','Available'),
(2,'201','Block B',2,50,'Lecture','Available');
INSERT INTO Calendar_Date VALUES
('2026-11-23','Monday'),('2026-11-24','Tuesday');
INSERT INTO Class_Schedule VALUES
(1,1,1,'09:00:00','10:00:00','2026-11-23','Scheduled'),
(2,2,2,'10:00:00','11:00:00','2026-11-24','Scheduled');
INSERT INTO Attendance VALUES
(1,1,1,'Present','2026-11-23 09:05:00','On time'),
(2,2,1,'Late','2026-11-23 09:15:00','Arrived late'),
(3,1,2,'Present','2026-11-24 10:05:00','On time');
INSERT INTO Assignment VALUES
(1,1,1,'Normalization','Normalize the schema','2026-11-20','2026-11-30 23:59:00',20,'Published'),
(2,2,2,'Relations','Solve relation exercises','2026-11-20','2026-11-29 23:59:00',10,'Published');
INSERT INTO Submission VALUES
(1,1,1,'2026-11-25','12:00:00','phase3.pdf',18,'Submitted','Good'),
(2,2,1,'2026-11-25','13:00:00','relations.pdf',9,'Submitted','Good');
INSERT INTO Examination VALUES
(1,1,'Mid Term','2026-11-21','09:00:00','10:00:00',50,'Written','Completed'),
(2,2,'Mid Term','2026-11-22','09:00:00','10:00:00',50,'Written','Completed');
INSERT INTO Result VALUES
(1,1,1,43,'A','Published','2026-11-24'),
(2,1,2,45,'A','Published','2026-11-24');
INSERT INTO Learning_Resource VALUES
(1,1,1,'Normalization Notes','PDF','2026-11-20','https://example.edu/dbms/notes','Available'),
(2,2,2,'Relations Notes','PDF','2026-11-20','https://example.edu/math/notes','Available');
