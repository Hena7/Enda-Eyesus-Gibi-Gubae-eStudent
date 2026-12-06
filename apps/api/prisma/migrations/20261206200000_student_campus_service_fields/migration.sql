-- Add editable Gibi Gubae service division and university campus details to students
ALTER TABLE "students"
  ADD COLUMN "service_department" VARCHAR(120),
  ADD COLUMN "university_department" VARCHAR(150),
  ADD COLUMN "study_year" VARCHAR(60),
  ADD COLUMN "dorm_block" VARCHAR(40),
  ADD COLUMN "dorm_room" VARCHAR(40);
