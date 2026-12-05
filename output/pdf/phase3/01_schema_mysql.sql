-- Phase 3 | Alankrit Narang | 2510992793 | Section 3G9
-- MySQL 8.0.16+; use a fresh database. No DROP statements.
CREATE DATABASE IF NOT EXISTS smart_classroom_phase3_2510992793;
USE smart_classroom_phase3_2510992793;
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';

CREATE TABLE Department (
Department_ID INT AUTO_INCREMENT PRIMARY KEY,
Department_Name VARCHAR(100) NOT NULL,
Department_Code VARCHAR(15) NOT NULL UNIQUE,
Office_Location VARCHAR(100),
Contact_Email VARCHAR(150)
);
CREATE TABLE Student (
Student_ID INT AUTO_INCREMENT PRIMARY KEY,
Department_ID INT NOT NULL,
First_Name VARCHAR(50) NOT NULL,
Last_Name VARCHAR(50) NOT NULL,
Email VARCHAR(150) NOT NULL UNIQUE,
Phone VARCHAR(25),
Date_of_Birth DATE,
Admission_Date DATE NOT NULL,
Semester TINYINT NOT NULL,
Section VARCHAR(10) NOT NULL,
CONSTRAINT ck_student_sem CHECK (Semester BETWEEN 1 AND 12),
Student_Status ENUM('Active','Graduated','Suspended','Withdrawn') NOT NULL DEFAULT 'Active',
FOREIGN KEY (Department_ID) REFERENCES Department(Department_ID)
);
CREATE TABLE Faculty (
Faculty_ID INT AUTO_INCREMENT PRIMARY KEY,
Department_ID INT NOT NULL,
First_Name VARCHAR(50) NOT NULL,
Last_Name VARCHAR(50) NOT NULL,
Email VARCHAR(150) NOT NULL UNIQUE,
Phone VARCHAR(25),
Designation VARCHAR(60),
Joining_Date DATE NOT NULL,
Specialization VARCHAR(100),
Faculty_Status ENUM('Active','On_Leave','Retired','Inactive') NOT NULL DEFAULT 'Active',
FOREIGN KEY (Department_ID) REFERENCES Department(Department_ID)
);
CREATE TABLE Course (
Course_ID INT AUTO_INCREMENT PRIMARY KEY,
Department_ID INT NOT NULL,
Course_Code VARCHAR(20) NOT NULL UNIQUE,
Course_Name VARCHAR(120) NOT NULL,
Credits TINYINT UNSIGNED NOT NULL,
Semester TINYINT UNSIGNED NOT NULL,
Course_Type VARCHAR(30),
Course_Status ENUM('Active','Inactive','Completed') NOT NULL DEFAULT 'Active',
FOREIGN KEY (Department_ID) REFERENCES Department(Department_ID),
CHECK (Credits > 0),
CHECK (Semester BETWEEN 1 AND 12)
);
CREATE TABLE Enrollment (
Enrollment_ID INT AUTO_INCREMENT PRIMARY KEY,
Student_ID INT NOT NULL,
Course_ID INT NOT NULL,
Enrollment_Date DATE NOT NULL,
Semester TINYINT UNSIGNED NOT NULL,
Academic_Year VARCHAR(9) NOT NULL,
Enrollment_Status ENUM('Active','Completed','Dropped','Cancelled') NOT NULL DEFAULT 'Active',
FOREIGN KEY (Student_ID) REFERENCES Student(Student_ID),
FOREIGN KEY (Course_ID) REFERENCES Course(Course_ID),
UNIQUE (Student_ID, Course_ID, Semester, Academic_Year)
);
CREATE TABLE Teaching_Assignment (
Teaching_ID INT AUTO_INCREMENT PRIMARY KEY,
Faculty_ID INT NOT NULL,
Course_ID INT NOT NULL,
Academic_Year VARCHAR(9) NOT NULL,
Semester TINYINT UNSIGNED NOT NULL,
FOREIGN KEY (Faculty_ID) REFERENCES Faculty(Faculty_ID),
FOREIGN KEY (Course_ID) REFERENCES Course(Course_ID),
UNIQUE (Faculty_ID, Course_ID, Academic_Year, Semester)
);
CREATE TABLE Classroom (
Classroom_ID INT AUTO_INCREMENT PRIMARY KEY,
Room_Number VARCHAR(20) NOT NULL,
Building_Name VARCHAR(100) NOT NULL,
Floor_Number SMALLINT,
Capacity INT UNSIGNED NOT NULL,
Room_Type VARCHAR(30),
Room_Status ENUM('Available','Occupied','Maintenance','Inactive') NOT NULL DEFAULT 'Available',
UNIQUE (Building_Name, Room_Number),
CHECK (Capacity > 0)
);
CREATE TABLE Calendar_Date (
Class_Date DATE PRIMARY KEY,
Day VARCHAR(10) NOT NULL,
CONSTRAINT ck_calendar_day CHECK
 (Day = ELT(DAYOFWEEK(Class_Date), 'Sunday', 'Monday', 'Tuesday',
 'Wednesday', 'Thursday', 'Friday', 'Saturday'))
);
CREATE TABLE Class_Schedule (
Schedule_ID INT AUTO_INCREMENT PRIMARY KEY,
Course_ID INT NOT NULL,
Classroom_ID INT NOT NULL,
Start_Time TIME NOT NULL,
End_Time TIME NOT NULL,
Class_Date DATE NOT NULL,
Schedule_Status VARCHAR(20) NOT NULL DEFAULT 'Scheduled',
FOREIGN KEY (Course_ID) REFERENCES Course(Course_ID),
FOREIGN KEY (Classroom_ID) REFERENCES Classroom(Classroom_ID),
FOREIGN KEY (Class_Date) REFERENCES Calendar_Date(Class_Date),
CHECK (End_Time > Start_Time)
);
CREATE TABLE Attendance (
Attendance_ID INT AUTO_INCREMENT PRIMARY KEY,
Student_ID INT NOT NULL,
Schedule_ID INT NOT NULL,
Attendance_Status ENUM('Present','Absent','Late') NOT NULL,
Recorded_Time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
Remarks VARCHAR(255),
FOREIGN KEY (Student_ID) REFERENCES Student(Student_ID),
FOREIGN KEY (Schedule_ID) REFERENCES Class_Schedule(Schedule_ID),
UNIQUE (Student_ID, Schedule_ID)
);
CREATE TABLE Assignment (
Assignment_ID INT AUTO_INCREMENT PRIMARY KEY,
Faculty_ID INT NOT NULL,
Course_ID INT NOT NULL,
Assignment_Title VARCHAR(150) NOT NULL,
Description TEXT,
Assigned_Date DATE NOT NULL,
Due_Date DATETIME NOT NULL,
Maximum_Marks DECIMAL(7,2) NOT NULL,
Assignment_Status ENUM('Draft','Published','Closed','Cancelled') NOT NULL DEFAULT 'Draft',
FOREIGN KEY (Faculty_ID) REFERENCES Faculty(Faculty_ID),
FOREIGN KEY (Course_ID) REFERENCES Course(Course_ID),
CHECK (Maximum_Marks > 0)
);
CREATE TABLE Submission (
Submission_ID INT AUTO_INCREMENT PRIMARY KEY,
Assignment_ID INT NOT NULL,
Student_ID INT NOT NULL,
Submission_Date DATE,
Submission_Time TIME,
File_Reference VARCHAR(500),
Obtained_Marks DECIMAL(7,2),
Submission_Status ENUM('Submitted','Late','Not_Submitted','Resubmission') NOT NULL,
Faculty_Remarks TEXT,
FOREIGN KEY (Assignment_ID) REFERENCES Assignment(Assignment_ID),
FOREIGN KEY (Student_ID) REFERENCES Student(Student_ID),
UNIQUE (Assignment_ID, Student_ID),
CHECK (Obtained_Marks IS NULL OR Obtained_Marks >= 0)
);
CREATE TABLE Examination (
Exam_ID INT AUTO_INCREMENT PRIMARY KEY,
Course_ID INT NOT NULL,
Exam_Name VARCHAR(120) NOT NULL,
Exam_Date DATE NOT NULL,
Start_Time TIME NOT NULL,
End_Time TIME NOT NULL,
Maximum_Marks DECIMAL(7,2) NOT NULL,
Exam_Type VARCHAR(30),
Exam_Status ENUM('Scheduled','Completed','Cancelled','Postponed') NOT NULL DEFAULT 'Scheduled',
FOREIGN KEY (Course_ID) REFERENCES Course(Course_ID),
CHECK (End_Time > Start_Time),
CHECK (Maximum_Marks > 0)
);
CREATE TABLE Result (
Result_ID INT AUTO_INCREMENT PRIMARY KEY,
Student_ID INT NOT NULL,
Exam_ID INT NOT NULL,
Marks_Obtained DECIMAL(7,2),
Grade VARCHAR(5),
Result_Status ENUM('Pending','Published','Withheld') NOT NULL DEFAULT 'Pending',
Published_Date DATE,
FOREIGN KEY (Student_ID) REFERENCES Student(Student_ID),
FOREIGN KEY (Exam_ID) REFERENCES Examination(Exam_ID),
UNIQUE (Student_ID, Exam_ID),
CHECK (Marks_Obtained IS NULL OR Marks_Obtained >= 0)
);
CREATE TABLE Learning_Resource (
Resource_ID INT AUTO_INCREMENT PRIMARY KEY,
Faculty_ID INT NOT NULL,
Course_ID INT NOT NULL,
Resource_Title VARCHAR(150) NOT NULL,
Resource_Type VARCHAR(40),
Upload_Date DATE NOT NULL,
Resource_Link VARCHAR(1000) NOT NULL,
Resource_Status ENUM('Available','Archived','Removed') NOT NULL DEFAULT 'Available',
FOREIGN KEY (Faculty_ID) REFERENCES Faculty(Faculty_ID),
FOREIGN KEY (Course_ID) REFERENCES Course(Course_ID)
);

CREATE VIEW Schedule_Phase2 AS
SELECT s.Schedule_ID, s.Course_ID, s.Classroom_ID, d.Day,
 s.Start_Time, s.End_Time, s.Class_Date, s.Schedule_Status
FROM Class_Schedule s JOIN Calendar_Date d USING (Class_Date);

CREATE VIEW Attendance_Phase2 AS
SELECT a.Attendance_ID, a.Student_ID, a.Schedule_ID,
 s.Class_Date AS Attendance_Date, a.Attendance_Status,
 a.Recorded_Time, a.Remarks
FROM Attendance a JOIN Class_Schedule s USING (Schedule_ID);
