from pathlib import Path
import re, json, subprocess, html
import pdfplumber
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Preformatted, Image, KeepTogether
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from PIL import Image as PILImage, ImageDraw, ImageFont

ROOT=Path('/Users/himanshugarg/Documents/Work/CU/OnlineCompiler')
OUT=ROOT/'output/pdf/phase3'
SRC=Path('/Users/himanshugarg/Library/Containers/net.whatsapp.WhatsApp/Data/tmp/documents/31F34C3D-159A-4ADE-A659-1156E4985AFC/2510992793_phase2.pdf')
text='\n'.join(p.extract_text() or '' for p in pdfplumber.open(SRC).pages)
ddl=text[text.index('CREATE TABLE Department ('):text.index('6. Key Constraints')]
ddl=re.sub(r'\nPAGE \d+\n','\n',ddl)
tables={}
for name,body in re.findall(r'CREATE TABLE (\w+) \((.*?)\n\);',ddl,re.S):
    tables[name]=[line.strip().split()[0] for line in body.splitlines() if re.match(r'^\w+ (?:INT|VARCHAR|DATE|TIME|TINYINT|SMALLINT|TEXT|DECIMAL|ENUM)',line.strip())]
assert len(tables)==14, tables.keys()
original={k:list(v) for k,v in tables.items()}
ddl=ddl.replace('Day VARCHAR(10),\n','').replace('Class_Date DATE,','Class_Date DATE NOT NULL,')
ddl=ddl.replace('Attendance_Date DATE NOT NULL,\n','')
ddl=ddl.replace('FOREIGN KEY (Classroom_ID) REFERENCES Classroom(Classroom_ID),','FOREIGN KEY (Classroom_ID) REFERENCES Classroom(Classroom_ID),\nFOREIGN KEY (Class_Date) REFERENCES Calendar_Date(Class_Date),')
calendar="""CREATE TABLE Calendar_Date (
Class_Date DATE PRIMARY KEY,
Day VARCHAR(10) NOT NULL,
CONSTRAINT ck_calendar_day CHECK
 (Day = ELT(DAYOFWEEK(Class_Date), 'Sunday', 'Monday', 'Tuesday',
 'Wednesday', 'Thursday', 'Friday', 'Saturday'))
);
"""
ddl=ddl.replace('CREATE TABLE Class_Schedule (',calendar+'CREATE TABLE Class_Schedule (')
ddl=ddl.replace('CHECK (Credits > 0)','CHECK (Credits > 0),\nCHECK (Semester BETWEEN 1 AND 12)')
ddl=ddl.replace("Student_Status ENUM", "CONSTRAINT ck_student_sem CHECK (Semester BETWEEN 1 AND 12),\nStudent_Status ENUM")
ddl=ddl.replace('CHECK (Maximum_Marks > 0)\n);','CHECK (Maximum_Marks > 0)\n);')
header="-- Phase 3 | Alankrit Narang | 2510992793 | Section 3G9\n-- MySQL 8.0.16+; use a fresh database. No DROP statements.\nCREATE DATABASE IF NOT EXISTS smart_classroom_phase3_2510992793;\nUSE smart_classroom_phase3_2510992793;\nSET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION';\n\n"
views="""
CREATE VIEW Schedule_Phase2 AS
SELECT s.Schedule_ID, s.Course_ID, s.Classroom_ID, d.Day,
 s.Start_Time, s.End_Time, s.Class_Date, s.Schedule_Status
FROM Class_Schedule s JOIN Calendar_Date d USING (Class_Date);

CREATE VIEW Attendance_Phase2 AS
SELECT a.Attendance_ID, a.Student_ID, a.Schedule_ID,
 s.Class_Date AS Attendance_Date, a.Attendance_Status,
 a.Recorded_Time, a.Remarks
FROM Attendance a JOIN Class_Schedule s USING (Schedule_ID);
"""
inserts="""INSERT INTO Department VALUES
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
"""
checks=[('Table inventory',"SHOW FULL TABLES;"),
('Sample records in every table','\nUNION ALL\n'.join(f"SELECT '{t}' AS Table_Name, COUNT(*) AS Row_Count FROM {t}" for t in list(tables)+['Calendar_Date'])+';'),
('Enrollment JOIN',"SELECT s.Student_ID, s.First_Name, c.Course_Code, e.Academic_Year\nFROM Enrollment e JOIN Student s USING(Student_ID)\nJOIN Course c USING(Course_ID) ORDER BY e.Enrollment_ID;"),
('Attendance JOIN and restored date',"SELECT a.Attendance_ID, s.First_Name, c.Course_Code,\n a.Attendance_Date, d.Day, a.Attendance_Status\nFROM Attendance_Phase2 a JOIN Student s USING(Student_ID)\nJOIN Class_Schedule cs USING(Schedule_ID)\nJOIN Calendar_Date d ON d.Class_Date=cs.Class_Date\nJOIN Course c ON c.Course_ID=cs.Course_ID ORDER BY a.Attendance_ID;"),
('Result JOIN',"SELECT s.First_Name, c.Course_Code, ex.Exam_Name,\n r.Marks_Obtained, ex.Maximum_Marks, r.Grade\nFROM Result r JOIN Student s USING(Student_ID)\nJOIN Examination ex USING(Exam_ID)\nJOIN Course c USING(Course_ID) ORDER BY r.Result_ID;"),
('Lossless date reconstruction',"SELECT\n (SELECT COUNT(*) FROM Attendance) AS Attendance_Base,\n (SELECT COUNT(*) FROM Attendance_Phase2) AS Attendance_Restored,\n (SELECT COUNT(*) FROM Class_Schedule) AS Schedule_Base,\n (SELECT COUNT(*) FROM Schedule_Phase2) AS Schedule_Restored,\n (SELECT COUNT(*) FROM Class_Schedule s LEFT JOIN Calendar_Date d\n ON s.Class_Date=d.Class_Date WHERE d.Class_Date IS NULL) AS Missing_Dates;"),
('Foreign key inventory',"SELECT TABLE_NAME,COLUMN_NAME,REFERENCED_TABLE_NAME\nFROM information_schema.KEY_COLUMN_USAGE\nWHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL\nORDER BY TABLE_NAME,COLUMN_NAME;"),
('No FD counterexamples for attendance date',"SELECT Schedule_ID FROM Attendance_Phase2\nGROUP BY Schedule_ID HAVING COUNT(DISTINCT Attendance_Date)>1;"),
('No over-maximum marks in sample',"SELECT 'Submission' AS Violation, s.Submission_ID AS ID\nFROM Submission s JOIN Assignment a USING(Assignment_ID)\nWHERE s.Obtained_Marks>a.Maximum_Marks\nUNION ALL\nSELECT 'Result', r.Result_ID FROM Result r\nJOIN Examination e USING(Exam_ID) WHERE r.Marks_Obtained>e.Maximum_Marks;")]
failures=[('Primary key rejects duplicate',"INSERT INTO Department VALUES (1,'Duplicate','DUP','Block X','dup@example.edu');",'ERROR 1062'),
('Foreign key rejects missing parent',"INSERT INTO Enrollment VALUES (99,999,1,'2026-08-01',3,'2026-2027','Active');",'ERROR 1452'),
('Alternate key rejects duplicate enrollment',"INSERT INTO Enrollment VALUES (99,1,1,'2026-08-01',3,'2026-2027','Active');",'ERROR 1062'),
('CHECK rejects nonpositive marks',"INSERT INTO Assignment VALUES (99,1,1,'Invalid','Test','2026-11-20','2026-11-30 23:59:00',0,'Draft');",'ERROR 3819'),
('Calendar rejects wrong weekday',"INSERT INTO Calendar_Date VALUES ('2026-11-25','Monday');",'ERROR 3819')]
OUT.mkdir(parents=True,exist_ok=True)
(OUT/'01_schema_mysql.sql').write_text(header+ddl+views)
(OUT/'02_sample_data.sql').write_text('USE smart_classroom_phase3_2510992793;\n'+inserts)
(OUT/'03_verification.sql').write_text('USE smart_classroom_phase3_2510992793;\n\n'+'\n\n'.join('-- '+n+'\n'+q for n,q in checks))
(OUT/'04_expected_failures.sql').write_text('-- Run statements separately. Each must fail; no row should be inserted.\nUSE smart_classroom_phase3_2510992793;\n\n'+'\n\n'.join('-- '+n+'; expected '+e+'\n'+q for n,q,e in failures))
(OUT/'metadata.json').write_text(json.dumps({'original':original,'checks':checks,'failures':failures},indent=2))
print('Created schema, sample data and verification scripts; 14 source entities parsed.')
