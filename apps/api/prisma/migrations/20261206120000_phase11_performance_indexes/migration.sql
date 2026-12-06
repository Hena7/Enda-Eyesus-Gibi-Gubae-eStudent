-- Phase 11: Composite offering-scoped indexes for grading & attendance performance at scale
CREATE INDEX "student_assessment_marks_course_offering_id_enrollment_id_idx"
  ON "student_assessment_marks"("course_offering_id", "enrollment_id");

CREATE INDEX "attendance_records_course_offering_id_enrollment_id_idx"
  ON "attendance_records"("course_offering_id", "enrollment_id");
