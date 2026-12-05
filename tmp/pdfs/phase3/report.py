from pathlib import Path
import json, html, textwrap, math
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, PageBreak, Preformatted, Image, KeepTogether
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from PIL import Image as PI, ImageDraw, ImageFont

ROOT=Path('/Users/himanshugarg/Documents/Work/CU/OnlineCompiler')
OUT=ROOT/'output/pdf/phase3'
meta=json.loads((OUT/'metadata.json').read_text()); orig=meta['original']
results=json.loads((OUT/'execution_results.json').read_text())
pdfmetrics.registerFont(TTFont('Arial','/System/Library/Fonts/Supplemental/Arial.ttf'))
pdfmetrics.registerFont(TTFont('ArialBold','/System/Library/Fonts/Supplemental/Arial Bold.ttf'))
pdfmetrics.registerFontFamily('Arial',normal='Arial',bold='ArialBold',italic='Arial',boldItalic='ArialBold')
styles=getSampleStyleSheet()
for name in ['Normal','BodyText','Heading1','Heading2','Heading3','Title']:
    styles[name].fontName='ArialBold' if name.startswith('Heading') or name=='Title' else 'Arial'
styles['BodyText'].fontSize=9; styles['BodyText'].leading=13; styles['BodyText'].spaceAfter=7
styles['Heading1'].fontSize=16; styles['Heading1'].leading=20; styles['Heading1'].textColor=colors.HexColor('#15344c')
styles['Heading2'].fontSize=11; styles['Heading2'].leading=15
styles['Heading1'].keepWithNext=True
styles['Heading2'].keepWithNext=True
styles['Heading3'].keepWithNext=True
styles.add(ParagraphStyle('Small',parent=styles['BodyText'],fontSize=8,leading=11))
styles.add(ParagraphStyle('CodeSmall',fontName='Courier',fontSize=7,leading=9,spaceAfter=8))
story=[]
def p(s,style='BodyText'): story.append(Paragraph(s,styles[style]))
def h(s): p(s,'Heading2')
def section(s): story.append(PageBreak()); p(s,'Heading1')
def code(s):
    lines=[]
    for line in s.splitlines():
        lines+=textwrap.wrap(line,width=100,replace_whitespace=False,drop_whitespace=False,subsequent_indent='  ') or ['']
    story.append(Preformatted('\n'.join(lines),styles['CodeSmall']))
def tab(rows,widths=None):
    data=[[Paragraph(html.escape(str(x)),styles['Small']) for x in row] for row in rows]
    t=Table(data,colWidths=widths or [140,360],repeatRows=1,hAlign='LEFT')
    t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#e5edf4')),('VALIGN',(0,0),(-1,-1),'TOP'),('GRID',(0,0),(-1,-1),.3,colors.HexColor('#c6d0da')),('LEFTPADDING',(0,0),(-1,-1),7),('RIGHTPADDING',(0,0),(-1,-1),7),('TOPPADDING',(0,0),(-1,-1),6),('BOTTOMPADDING',(0,0),(-1,-1),6)]))
    story.append(t); story.append(Spacer(1,9))

alts={
'Department':[['Department_ID'],['Department_Code']],
'Student':[['Student_ID'],['Email']],
'Faculty':[['Faculty_ID'],['Email']],
'Course':[['Course_ID'],['Course_Code']],
'Enrollment':[['Enrollment_ID'],['Student_ID','Course_ID','Semester','Academic_Year']],
'Teaching_Assignment':[['Teaching_ID'],['Faculty_ID','Course_ID','Academic_Year','Semester']],
'Classroom':[['Classroom_ID'],['Building_Name','Room_Number']],
'Class_Schedule':[['Schedule_ID']],
'Attendance':[['Attendance_ID'],['Student_ID','Schedule_ID']],
'Assignment':[['Assignment_ID']],
'Submission':[['Submission_ID'],['Assignment_ID','Student_ID']],
'Examination':[['Exam_ID']],
'Result':[['Result_ID'],['Student_ID','Exam_ID']],
'Learning_Resource':[['Resource_ID']]}
pk={t:ks[0][0] for t,ks in alts.items()}
final={t:[a for a in attrs if not (t=='Class_Schedule' and a=='Day') and not (t=='Attendance' and a=='Attendance_Date')] for t,attrs in orig.items()}
final['Calendar_Date']=['Class_Date','Day']
reasons={
'Department':'Each department has one identity and a unique mandatory code.',
'Student':'Each student has one record and a unique mandatory student email.',
'Faculty':'Each faculty member has one record and a unique mandatory faculty email.',
'Course':'Each course has one identity and a unique mandatory course code.',
'Enrollment':'One enrollment exists per student, course, semester and academic year. Semester here is the enrollment term, not necessarily the course recommended semester.',
'Teaching_Assignment':'A faculty/course/year/semester combination is assigned at most once. Multiple faculty may teach a course.',
'Classroom':'Building and room number together identify a room; room number alone does not.',
'Class_Schedule':'A schedule ID identifies one dated class session. No uniqueness of course/date or room/start time is assumed.',
'Attendance':'At most one attendance record exists per student and scheduled session.',
'Assignment':'An assignment ID identifies its creator, course and assignment details; titles are not unique.',
'Submission':'One current submission record exists per assignment/student pair. Resubmission updates it; attempt history is outside this schema.',
'Examination':'An exam ID identifies one exam event. Course, exam name or date alone need not be unique.',
'Result':'At most one result record exists for each student/exam pair.',
'Learning_Resource':'A resource ID identifies its uploader, course and resource details. A link or title need not be unique.'}

p('DATABASE MANAGEMENT SYSTEMS','Heading2')
p('Project - Phase 3','Title')
p('Database Normalization and Table Implementation','Heading1')
p('Smart Classroom Management and Academic Monitoring System','Heading2')
p('<b>Submitted by:</b> Alankrit Narang<br/><b>Roll No.:</b> 2510992793<br/><b>Section:</b> 3G9<br/><b>Date:</b> 25 November 2026')
p('Based on the supplied Phase 2 E-R design and MySQL schema. The student details above are copied from that submission.')
h('Scope and interpretation')
p('The 14 Phase 2 entities and their original relationships are retained. Two date redundancies are normalized: Class_Schedule.Day is separated by date, and Attendance.Attendance_Date is recovered from the referenced session. The final database has 15 base tables and two compatibility views.')
p('<b>Explicit business-rule clarifications:</b> Class_Date is mandatory because every schedule represents a dated session. Day means the English weekday of Class_Date. Attendance_Date means the date of that session; Recorded_Time is the recording timestamp and may differ. If Attendance_Date instead means an independent reporting date, it must remain in Attendance and Schedule_ID does not determine it. These interpretations are declared rather than inferred from sample data.')
p('Marks and grades do not have a global FD: grading policy and course thresholds are not specified. Phone numbers are single optional values. Faculty IDs in Assignment and Learning_Resource retain their separate roles; no assumption makes an uploader, assignment creator and course teacher the same person.')
h('Sections')
for s in ['1. Original combined relation','2. Functional dependencies and business rules','3. Attribute closures','4. Candidate keys and minimality','5. Normalization: 1NF, 2NF, 3NF and BCNF','6. Final normalized schema','7. SQL CREATE TABLE statements','8. SQL INSERT statements','9. Verification and JOIN queries','10. Final normalization status','11. SQL execution evidence']:
    p(s)
p('Execution evidence uses real MySQL 8.0.46 results from an isolated temporary instance. The evidence images are rendered captures of the saved query output, not screenshots of MySQL Workbench. No application or production database was modified.','Small')

section('1. Original combined relation')
p('<b>Relation:</b> ACADEMIC_CATALOGUE_ALL. Every attribute uses its source-table prefix, written T.Attribute. Thus Student.Department_ID and Course.Department_ID are distinct columns, and Student.Email differs from Faculty.Email. This naming preserves every original column without falsely equating different roles.')
p('<b>Row meaning:</b> one catalogue tuple containing one independently selected row from each of the 14 source relations. Formally U = Department x Student x ... x Learning_Resource (Cartesian product). This is a theoretical universal relation for the required normalization exercise; it is never materialized for application use. It is deliberately not a single student/course/session event. Such an event would omit optional entities or incorrectly equate unrelated faculty, course and department roles.')
p('The product interpretation assumes nonempty component relations for this exercise. In the implemented database, each component is stored independently and may be empty. An inner join cannot preserve every optional entity. The losslessness claim below applies to this explicitly defined product U, not to an arbitrary universal event table.')
p(f'<b>Complete attribute list ({sum(map(len,orig.values()))} columns):</b> U(')
for t,attrs in orig.items():
    p('<b>'+t+'.</b> '+', '.join(attrs)+'.','Small')
p('). Every item above is qualified by the table prefix, including repeated column names. All original primary and foreign keys are included.')
p('One candidate key K0 is the union of the 14 qualified source primary keys. Its full list and all alternative candidate keys are defined in Section 4. Neither Student.Student_ID nor any one source ID identifies the whole catalogue tuple.')

section('2. Functional dependencies and business rules')
p('Notation: Attr(T) means exactly the full attribute list of table T in Section 1. T.X -> Attr(T) means X determines every other attribute in that same qualified block. Trivial right-hand-side attributes can be omitted. The following is a generating FD cover: all other valid FDs follow by Armstrong inference. Splitting right sides produces singleton FDs if required.')
for i,(t,keys) in enumerate(alts.items(),1):
    h(f'F{i}: {t}')
    for key in keys:
        p(html.escape(t+'.{'+', '.join(key)+'} -> Attr('+t+')'),'Small')
    p(reasons[t],'Small')
h('F15: date determines weekday')
p('Class_Schedule.Class_Date -> Class_Schedule.Day. A given calendar date has one weekday. In the final schema this is Calendar_Date.Class_Date -> Day.')
h('F16: scheduled session determines attendance date')
p('Attendance.Schedule_ID -> Attendance.Attendance_Date, under the declared session-date interpretation. All students attending the same session share its date. In the final schema the date is obtained by joining Attendance.Schedule_ID to Class_Schedule.Schedule_ID.')
h('What is not an FD')
p('Foreign keys are inclusion constraints. In this independent catalogue product, Attendance.Schedule_ID does not determine the independently selected Class_Schedule row. It determines the date of its referenced schedule in the underlying database. Likewise Student.Department_ID does not select the independent Department block of U. Operational JOIN queries explicitly use the FK equality. A key-only FD analysis must not silently turn every relationship into an equality across arbitrary row roles.')
p('No Student_ID -> Course_ID, Course_ID -> Faculty_ID, Course_ID -> Enrollment.Semester, Marks_Obtained -> Grade, Course_Name -> Course_ID or Resource_Link -> Resource_ID is assumed. Sample coincidences do not establish business rules. Only the listed unique identifiers and the two declared date rules generate the FD set.')

section('3. Attribute closure calculations')
p('Closure is computed under F1-F16. Start with X, repeatedly add the right side of every FD whose left side is present, and stop when no attribute is added. Qualified blocks are disjoint.')
h('3.1 Department identifier and alternate code')
code('X0 = {Department.Department_ID}\nX1 = X0 union Attr(Department)   [F1]\nX2 = X1                       [fixed point]\n{Department.Department_Code}+ = Attr(Department) [F1]')
p('Neither closure contains the Student or Faculty block. A department key is a local candidate key, not a key of the whole U.')
h('3.2 Enrollment natural key: every step')
code('X0 = {Enrollment.Student_ID, Enrollment.Course_ID,\n      Enrollment.Semester, Enrollment.Academic_Year}\nX1 = X0 union {Enrollment.Enrollment_ID, Enrollment.Enrollment_Date,\n               Enrollment.Enrollment_Status}  [F5]\nX2 = X1 = Attr(Enrollment)                    [fixed point]')
p('Removing any one determinant attribute stops F5 from firing. No rule derives that missing attribute from the other three. Its closure is then only the remaining three attributes. The same reasoning applies to the teaching-assignment natural key.')
h('3.3 Attendance and date dependency')
code('X0 = {Attendance.Schedule_ID}\nX1 = X0 union {Attendance.Attendance_Date}     [F16]\nX2 = X1                                      [fixed point]\n\nY0 = {Attendance.Student_ID, Attendance.Schedule_ID}\nY1 = Y0 union Attr(Attendance)                [F9]\nY2 = Y1                                      [fixed point]\n\n{Attendance.Student_ID}+ = {Attendance.Student_ID}')
p('Schedule_ID alone does not determine the attendance status or attendance ID. The pair is minimal; Schedule_ID -> Attendance_Date is a partial dependency on this alternate key.')
h('3.4 Schedule and calendar')
code('{Class_Schedule.Class_Date}+\n = {Class_Schedule.Class_Date, Class_Schedule.Day} [F15]\n\n{Class_Schedule.Schedule_ID}+\n = Attr(Class_Schedule) [F8; F15 adds no new attribute]')
p('Class_Date alone does not identify a schedule because many classes may occur on the same date. Schedule_ID -> Class_Date -> Day is therefore a transitive dependency inside the schedule block.')
h('3.5 All remaining local closures')
tab([['Determinant X','X+ at the fixed point']]+[[t+'.'+(' / '.join('{'+', '.join(k)+'}' for k in ks)),'Attr('+t+'); apply the corresponding Fi once, then stop. Each alternative listed has this same closure.'] for t,ks in alts.items() if t not in ['Department','Enrollment','Attendance','Class_Schedule']])
h('3.6 Global key closure')
p('Let T1,...,T14 be the source blocks in their Section 1 order. Let K0 = {T1.PK,...,T14.PK}. Define X0 = K0; for j = 1,...,14 define Xj = X(j-1) union Attr(Tj), applying the primary-key FD of block Tj. X14 contains every attribute of U, and the next iteration adds nothing. Therefore K0+ = Attr(U). These 14 explicit applications are independent; they may also fire in a single parallel pass.')
p('For any alternative global key K, first use the selected local alternate-key FD in each replaced block to derive its primary key. This yields K0 as a subset of K+. Then use the 14 steps above. Thus every key described in Section 4 determines all columns.')

section('4. Candidate keys and minimality')
tab([['Block','All local candidate keys']]+[[t,' OR '.join('('+', '.join(k)+')' for k in ks)] for t,ks in alts.items()])
p('<b>All global candidate keys, exactly:</b> choose exactly one listed local candidate key from each of the 14 rows above, qualify every attribute by its block, and take their union. This is a complete factored enumeration, not just examples. Ten blocks have two alternatives and four have one, so there are 2^10 = <b>1,024 global candidate keys</b>. A machine-readable file listing every key is supplied.')
p('<b>Chosen primary key K0:</b> '+', '.join(t+'.'+pk[t] for t in alts)+'.')
p('<b>Another candidate key K1:</b> take K0, replace Student.Student_ID with Student.Email, and replace Enrollment.Enrollment_ID with the four qualified enrollment natural-key attributes. The closure still equals U.')
p('<b>Minimality:</b> each selected local key is minimal. Because blocks have disjoint qualified attributes and no FD derives the identity of one block from another block, removing an attribute from any chosen local key makes that block incomplete. For K0 minus T.PK, no attribute of T can be derived. For a composite alternate key, removing any component leaves no full determinant of that block. Hence every described global key is minimal.')
p('<b>Completeness:</b> to derive a block identifier, a set must contain that primary key or the whole alternate key from the corresponding table row. F15 and F16 derive dates/day only, never a missing identity. Thus any global superkey contains one local candidate key per block. A minimal superkey cannot contain extra columns or both alternatives in the same block. There are no further candidate keys under the stated FD cover.')
p('<b>Terminology:</b> a candidate key is a minimal superkey; a primary key is the selected candidate key; a superkey may contain unnecessary attributes. K0 union {Student.First_Name} is a superkey but is not minimal. Local table candidate keys become the relevant operational keys after decomposition.')

section('5. Step-by-step normalization')
h('5.1 First Normal Form (1NF)')
p('<b>Before:</b> the conceptual collection of entity records could contain repeated rows or list-valued phones. <b>After:</b> U has one scalar value per qualified column and one independently selected row per entity. Optional scalar fields may be NULL in SQL; formal FD/key proofs concern legal scalar values and mandatory key attributes. There are no arrays, comma-separated lists or repeating column groups. Phone is one number per record. Therefore the combined relation is in 1NF. No attribute is removed at this stage.')
p('U is not in 2NF: Department.Department_ID -> Department_Name, for example, depends on only one component of K0. Student.Email -> Student.First_Name similarly uses only part of another global candidate key. Normalization must consider every candidate key, not merely the chosen primary key.')
h('5.2 Second Normal Form (2NF)')
p('<b>Before:</b> U, with the full attribute list in Section 1. <b>Violation:</b> non-prime details depend on a local identifier, which is a proper subset of a global key. In Attendance, Attendance.Schedule_ID -> Attendance_Date is also partial relative to the local alternate key (Student_ID, Schedule_ID).')
p('<b>After:</b> project U to the original entity blocks, except split Attendance into the following two relations:')
p('<b>Attendance_Core</b>(Attendance_ID PK, Student_ID FK, Schedule_ID FK, Attendance_Status, Recorded_Time, Remarks), alternate key (Student_ID, Schedule_ID).')
p('<b>Attendance_Session</b>(Schedule_ID PK/FK, Attendance_Date).')
p('The other 13 relations retain exactly their Section 1 attribute lists. Their PKs and alternate keys are in Section 4; their FKs are in Section 6. Each non-prime attribute now depends on a complete local key. Schedule still has a transitive date/day dependency, which does not violate 2NF because Schedule_ID is its only candidate key.')
p('<b>Lossless FD construction:</b> for each block, split R into block attributes B and R minus (B minus its PK). Their intersection is the block PK and it determines B, so each binary split is lossless. Retain a temporary Key_Spine(K0) relation after all splits. It has only independent prime identifiers, no nontrivial projected FDs and is BCNF. Attendance_Core/Attendance_Session intersect on Schedule_ID, which determines Attendance_Session, so this additional split is also lossless.')
p('For an arbitrary universal instance the Key_Spine must be retained, otherwise spurious combinations may appear. Here U was explicitly defined as a product, so its spine is exactly the product of the per-block key projections. Its join constraint is automatically satisfied; it may be omitted without changing this U. This removal uses the declared join dependency, not an FD-only losslessness claim. The application stores the 14 business entity blocks, never the product or the spine.')
h('5.3 Third Normal Form (3NF)')
p('<b>Before:</b> Class_Schedule(Schedule_ID, Course_ID, Classroom_ID, Day, Start_Time, End_Time, Class_Date, Schedule_Status). <b>Violation:</b> Schedule_ID -> Class_Date -> Day. Class_Date is not a superkey, and Day is non-prime.')
p('<b>After:</b> Class_Schedule(Schedule_ID PK, Course_ID FK, Classroom_ID FK, Start_Time, End_Time, Class_Date FK, Schedule_Status), and Calendar_Date(Class_Date PK, Day). The shared Class_Date determines Calendar_Date, proving the binary decomposition lossless. The original schedule is restored by Schedule_Phase2.')
p('Attendance_Session represents dates only for schedules with recorded attendance. Under the declared equality Attendance_Date = referenced Class_Schedule.Class_Date, it is redundant with a projection of the schedule rows selected by Attendance_Core. Replace its stored date with that join/projection. Attendance_Core is renamed Attendance, and Attendance_Phase2 restores all original attendance columns. This is an explicitly justified redundancy elimination under the date equality and FK constraints, not an unqualified FD decomposition of differently named columns.')
p('The other 12 business relations already satisfy 3NF: their projected nontrivial FDs have candidate-key determinants; no further non-key-to-non-key dependency is specified. The resulting schema is the 15 relations listed in Section 6.')
h('5.4 Boyce-Codd Normal Form (BCNF)')
p('<b>Before:</b> the 15 relations from 3NF. <b>Test:</b> inspect each projected nontrivial FD. Department_ID and Department_Code, for example, are both superkeys of Department. In Enrollment both Enrollment_ID and (Student_ID, Course_ID, Semester, Academic_Year) are superkeys. The same test applies to every key in Section 4.')
p('<b>After:</b> unchanged. Every nontrivial FD of each final relation has a superkey determinant. Calendar_Date has Class_Date -> Day and Class_Date is its key. The former non-superkey date dependencies have been separated or reconstructed. Therefore all 15 base relations are in BCNF under the stated FD cover; no table requires a 3NF-only exception.')
p('A surrogate primary key alone does not prove BCNF. This conclusion also checks natural candidate keys, date dependencies and the absence of an assumed global marks-to-grade rule. New business rules could require another normalization review.')

section('6. Final normalized schema')
for t,attrs in final.items():
    h(t)
    p(', '.join(attrs)+'.','Small')
    keys=alts.get(t,[['Class_Date']])
    p('<b>PK:</b> '+', '.join(keys[0])+'. <b>Other candidate key:</b> '+(' OR '.join('('+', '.join(k)+')' for k in keys[1:]) or 'None specified')+'.','Small')
    fks=[]
    for a in attrs:
        if a==keys[0][0]: continue
        target={'Department_ID':'Department.Department_ID','Student_ID':'Student.Student_ID','Course_ID':'Course.Course_ID','Faculty_ID':'Faculty.Faculty_ID','Classroom_ID':'Classroom.Classroom_ID','Schedule_ID':'Class_Schedule.Schedule_ID','Assignment_ID':'Assignment.Assignment_ID','Exam_ID':'Examination.Exam_ID'}.get(a)
        if t=='Class_Schedule' and a=='Class_Date': target='Calendar_Date.Class_Date'
        if target: fks.append(a+' -> '+target)
    p('<b>FK:</b> '+('; '.join(fks) or 'None')+'.','Small')
p('Compatibility views: Schedule_Phase2 restores Day, and Attendance_Phase2 restores Attendance_Date. Views are derived interfaces, not additional independently stored base relations. Original relationship directions and cardinalities are retained. Phase 2 recommended Teaching_ID in schedules and submission attempt history remain optional extensions outside this submission.')

section('7. SQL CREATE TABLE statements')
p('Target: MySQL 8.0.16 or later so CHECK constraints are enforced. The scripts were executed on MySQL 8.0.46. Use a fresh schema; CREATE TABLE intentionally fails if an earlier run already created its tables. No DROP or destructive reset is included. SQL files are the executable originals; PDF code is wrapped only for readability.')
code((OUT/'01_schema_mysql.sql').read_text())

section('8. SQL INSERT statements')
p('All sample names, emails, contact numbers, resource links and scores are illustrative. Every base table receives at least two rows. Parents are inserted before children; example dates match their weekday values.')
code((OUT/'02_sample_data.sql').read_text())

section('9. Verification and JOIN queries')
for title,q in meta['checks']:
    h(title); code(q)
h('Constraint rejection tests')
p('Execute each statement below separately. A duplicate PK, missing FK parent, duplicate alternate key, nonpositive maximum marks and incorrect weekday must each fail. The verification runner checks the MySQL error codes and confirms row counts remain unchanged. Expected errors are successful tests, not failed implementation.')
code((OUT/'04_expected_failures.sql').read_text())
h('Information preservation and dependency preservation')
p('For schedule decomposition, the shared Class_Date is a key of Calendar_Date, so joining it cannot duplicate a schedule and its mandatory FK prevents a missing calendar row. For attendance reconstruction, Schedule_ID references one mandatory schedule. The date equality ensures the recovered value equals the original attendance date. The sample check returns 3 attendance rows before and after, 2 schedules before and after, and 0 missing dates.')
p('Equal row counts are supporting evidence only. They do not prove arbitrary decomposition lossless. The determinant/intersection proof and the declared product/equality assumptions in Section 5 provide that argument. The product-spine limitation is part of that proof.')
p('All original local key FDs remain enforced by PK/UNIQUE constraints on their own tables. Class_Date -> Day is preserved in Calendar_Date. Schedule_ID -> Attendance_Date is implied by Attendance.Schedule_ID referencing Class_Schedule.Schedule_ID, whose FD yields Class_Date; Attendance_Phase2 exposes that value as Attendance_Date. That last dependency is enforced through the join/view and FK, rather than a redundant stored column. No original identity FD is lost. All original non-date columns are retained.')
p('A query with no counterexamples does not establish an FD for all future data. The proof uses the business rules, keys and constraints; sample queries demonstrate the implementation only.')

section('10. Final normalization status')
tab([['Table(s)','Highest form and justification'],['Department, Student, Faculty, Course, Enrollment, Teaching_Assignment, Classroom, Attendance, Submission, Result','BCNF: each listed determinant is a primary or alternate candidate key. Composite alternate keys remain minimal. The attendance date partial dependency has been removed.'],['Class_Schedule, Assignment, Examination, Learning_Resource','BCNF: their ID is the only specified candidate key and all nontrivial projected FDs have that determinant. Day is no longer stored in Class_Schedule.'],['Calendar_Date','BCNF: Class_Date is the key and determines Day. Different dates sharing a weekday do not make Day a key.']])
p('<b>Advantages:</b> student/course/faculty details are stored once per entity; alternate keys stop duplicate relationship records; a calendar weekday is stored once per date; attendance cannot carry a contradictory copied session date. A new department, student or course can be inserted independently. Deleting an attendance record does not delete a student or schedule. Updating a session date requires one schedule change, with the recovered attendance date following automatically.')
p('<b>Constraints beyond normalization:</b> the submitted SQL enforces keys, relationships, positive maxima/capacity/credits, nonnegative marks, schedule/exam time ordering, statuses, student semester range and weekday correctness. Cross-table maximum-mark checks, cancelled-session attendance rejection, enrollment eligibility, capacity allocation, publication rules and overlapping schedules still require application transactions or triggers, as already identified in Phase 2. They are not implied by BCNF and are not claimed as enforced here. The sample maximum-mark query finds no violations but is not a preventive constraint.')
p('No grade lookup is invented because a universal marks-to-grade policy was not supplied. No table remains below BCNF under the specified dependencies. The calendar table and date-reconstruction views are the only structural changes to the Phase 2 design.')

section('11. SQL execution evidence')
p('The following images contain the exact saved stdout/stderr from actual query execution against MySQL 8.0.46 on 25 November 2026. They are rendered console-output captures, not Workbench GUI screenshots. The full transcript and execution-results JSON are included for inspection. If evaluation specifically requires screenshots inside Workbench, run the supplied scripts there and capture its Results/Action Output panels.')
evidence=OUT/'evidence'; evidence.mkdir(exist_ok=True)
font=ImageFont.truetype('/System/Library/Fonts/Menlo.ttc',16)
for i,r in enumerate(results,1):
    h(f'11.{i} {r["title"]}')
    lines=['ACTUAL MYSQL EXECUTION | '+r['title'],'','mysql>']
    for line in r['sql'].splitlines(): lines+=textwrap.wrap(line,105,replace_whitespace=False) or ['']
    lines+=['']
    for line in r['output'].splitlines(): lines+=textwrap.wrap(line,105,replace_whitespace=False,drop_whitespace=False) or ['']
    w=1080; height=40+23*len(lines)
    im=PI.new('RGB',(w,height),'#12202d'); draw=ImageDraw.Draw(im)
    for j,line in enumerate(lines): draw.text((18,18+j*23),line,font=font,fill='#e8f0f7')
    file=evidence/f'{i:02d}.png'; im.save(file)
    width=495; scaled=height*width/w
    if scaled>610:
        width*=610/scaled; scaled=610
    story.append(Image(str(file),width=width,height=scaled,hAlign='LEFT')); story.append(Spacer(1,12))

def footer(c,doc):
    c.setStrokeColor(colors.HexColor('#c8d4df')); c.line(45,39,550,39)
    c.setFont('Arial',8); c.setFillColor(colors.HexColor('#486071'))
    c.drawString(45,27,'2510992793 | Smart Classroom | Phase 3')
    c.drawRightString(550,27,str(doc.page))
doc=SimpleDocTemplate(str(OUT/'2510992793_phase3.pdf'),pagesize=(595.28,841.89),rightMargin=45,leftMargin=45,topMargin=44,bottomMargin=52,title='Phase 3 - Database Normalization',author='Alankrit Narang')
doc.build(story,onFirstPage=footer,onLaterPages=footer)

import itertools
allkeys=[]
for combo in itertools.product(*(alts[t] for t in orig)):
    allkeys.append([t+'.'+a for t,k in zip(orig,combo) for a in k])
assert len(allkeys)==1024
(OUT/'all_1024_candidate_keys.json').write_text(json.dumps(allkeys,indent=2))
(OUT/'READ_ME.txt').write_text('PHASE 3 - Alankrit Narang / 2510992793 / 3G9\n\nMain report: 2510992793_phase3.pdf\nSource: supplied Phase 2 PDF.\nRun SQL files 01, 02 and 03 in order in MySQL 8.0.16+ using a fresh database.\nRun file 04 statements separately; every statement is expected to fail.\nTested successfully on isolated MySQL 8.0.46.\nexecution_log.txt and execution_results.json contain actual captured output.\nevidence/ contains rendered images of that output, not Workbench GUI screenshots.\nThe report states the date assumptions and the precise catalogue-product meaning\nof the universal relation; its 1024 candidate keys are enumerated in JSON.\nThe schema does not implement cross-table marks/status/scheduling rules.\nNo running OnlineCompiler application files were changed.\n')
print('Built PDF report, evidence images, complete candidate-key listing and readme.')
