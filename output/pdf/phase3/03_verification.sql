USE smart_classroom_phase3_2510992793;

-- Table inventory
SHOW FULL TABLES;

-- Sample records in every table
SELECT 'Department' AS Table_Name, COUNT(*) AS Row_Count FROM Department
UNION ALL
SELECT 'Student' AS Table_Name, COUNT(*) AS Row_Count FROM Student
UNION ALL
SELECT 'Faculty' AS Table_Name, COUNT(*) AS Row_Count FROM Faculty
UNION ALL
SELECT 'Course' AS Table_Name, COUNT(*) AS Row_Count FROM Course
UNION ALL
SELECT 'Enrollment' AS Table_Name, COUNT(*) AS Row_Count FROM Enrollment
UNION ALL
SELECT 'Teaching_Assignment' AS Table_Name, COUNT(*) AS Row_Count FROM Teaching_Assignment
UNION ALL
SELECT 'Classroom' AS Table_Name, COUNT(*) AS Row_Count FROM Classroom
UNION ALL
SELECT 'Class_Schedule' AS Table_Name, COUNT(*) AS Row_Count FROM Class_Schedule
UNION ALL
SELECT 'Attendance' AS Table_Name, COUNT(*) AS Row_Count FROM Attendance
UNION ALL
SELECT 'Assignment' AS Table_Name, COUNT(*) AS Row_Count FROM Assignment
UNION ALL
SELECT 'Submission' AS Table_Name, COUNT(*) AS Row_Count FROM Submission
UNION ALL
SELECT 'Examination' AS Table_Name, COUNT(*) AS Row_Count FROM Examination
UNION ALL
SELECT 'Result' AS Table_Name, COUNT(*) AS Row_Count FROM Result
UNION ALL
SELECT 'Learning_Resource' AS Table_Name, COUNT(*) AS Row_Count FROM Learning_Resource
UNION ALL
SELECT 'Calendar_Date' AS Table_Name, COUNT(*) AS Row_Count FROM Calendar_Date;

-- Enrollment JOIN
SELECT s.Student_ID, s.First_Name, c.Course_Code, e.Academic_Year
FROM Enrollment e JOIN Student s USING(Student_ID)
JOIN Course c USING(Course_ID) ORDER BY e.Enrollment_ID;

-- Attendance JOIN and restored date
SELECT a.Attendance_ID, s.First_Name, c.Course_Code,
 a.Attendance_Date, d.Day, a.Attendance_Status
FROM Attendance_Phase2 a JOIN Student s USING(Student_ID)
JOIN Class_Schedule cs USING(Schedule_ID)
JOIN Calendar_Date d ON d.Class_Date=cs.Class_Date
JOIN Course c ON c.Course_ID=cs.Course_ID ORDER BY a.Attendance_ID;

-- Result JOIN
SELECT s.First_Name, c.Course_Code, ex.Exam_Name,
 r.Marks_Obtained, ex.Maximum_Marks, r.Grade
FROM Result r JOIN Student s USING(Student_ID)
JOIN Examination ex USING(Exam_ID)
JOIN Course c USING(Course_ID) ORDER BY r.Result_ID;

-- Lossless date reconstruction
SELECT
 (SELECT COUNT(*) FROM Attendance) AS Attendance_Base,
 (SELECT COUNT(*) FROM Attendance_Phase2) AS Attendance_Restored,
 (SELECT COUNT(*) FROM Class_Schedule) AS Schedule_Base,
 (SELECT COUNT(*) FROM Schedule_Phase2) AS Schedule_Restored,
 (SELECT COUNT(*) FROM Class_Schedule s LEFT JOIN Calendar_Date d
 ON s.Class_Date=d.Class_Date WHERE d.Class_Date IS NULL) AS Missing_Dates;

-- Foreign key inventory
SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME,COLUMN_NAME;

-- No FD counterexamples for attendance date
SELECT Schedule_ID FROM Attendance_Phase2
GROUP BY Schedule_ID HAVING COUNT(DISTINCT Attendance_Date)>1;

-- No over-maximum marks in sample
SELECT 'Submission' AS Violation, s.Submission_ID AS ID
FROM Submission s JOIN Assignment a USING(Assignment_ID)
WHERE s.Obtained_Marks>a.Maximum_Marks
UNION ALL
SELECT 'Result', r.Result_ID FROM Result r
JOIN Examination e USING(Exam_ID) WHERE r.Marks_Obtained>e.Maximum_Marks;