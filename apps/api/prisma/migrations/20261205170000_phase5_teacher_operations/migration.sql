-- Phase 5: Teacher Operations (Attendance & Assessments / Marks)

CREATE TYPE "AttendanceSessionStatus" AS ENUM ('OPEN', 'FINALIZED');
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED');
CREATE TYPE "MarkStatus" AS ENUM ('GRADED', 'MISSING', 'EXCUSED');

CREATE TABLE "assessment_categories" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name_en" VARCHAR(100) NOT NULL,
    "name_am" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "assessment_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assessments" (
    "id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "title_en" VARCHAR(150) NOT NULL,
    "title_am" VARCHAR(150),
    "max_score" DECIMAL(7,2) NOT NULL,
    "assessment_date" DATE,
    "due_date" DATE,
    "sequence_order" INTEGER NOT NULL DEFAULT 1,
    "is_published_to_students" BOOLEAN NOT NULL DEFAULT false,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "created_by_teacher_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "assessments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "assessments_max_score_check" CHECK ("max_score" > 0)
);

CREATE TABLE "student_assessment_marks" (
    "id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "raw_score" DECIMAL(7,2),
    "status" "MarkStatus" NOT NULL DEFAULT 'GRADED',
    "remarks" TEXT,
    "entered_by_id" UUID NOT NULL,
    "updated_by_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "entered_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "student_assessment_marks_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "student_assessment_marks_raw_score_check" CHECK ("raw_score" IS NULL OR "raw_score" >= 0)
);

CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "session_date" DATE NOT NULL,
    "session_number" INTEGER NOT NULL DEFAULT 1,
    "start_time" VARCHAR(8),
    "end_time" VARCHAR(8),
    "topic_en" VARCHAR(180),
    "topic_am" VARCHAR(180),
    "conducted_by_teacher_id" UUID NOT NULL,
    "status" "AttendanceSessionStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "attendance_sessions_session_number_check" CHECK ("session_number" >= 1)
);

CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "attendance_session_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "remarks" TEXT,
    "recorded_by_id" UUID NOT NULL,
    "updated_by_id" UUID,
    "recorded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "assessment_categories_code_key" ON "assessment_categories"("code");
CREATE INDEX "assessment_categories_is_active_is_archived_idx" ON "assessment_categories"("is_active", "is_archived");

CREATE UNIQUE INDEX "assessments_id_course_offering_id_key" ON "assessments"("id", "course_offering_id");
CREATE INDEX "assessments_course_offering_id_category_id_idx" ON "assessments"("course_offering_id", "category_id");
CREATE INDEX "assessments_course_offering_id_sequence_order_idx" ON "assessments"("course_offering_id", "sequence_order");

CREATE UNIQUE INDEX "student_assessment_marks_enrollment_id_assessment_id_key" ON "student_assessment_marks"("enrollment_id", "assessment_id");
CREATE INDEX "student_assessment_marks_assessment_id_idx" ON "student_assessment_marks"("assessment_id");
CREATE INDEX "student_assessment_marks_enrollment_id_idx" ON "student_assessment_marks"("enrollment_id");

CREATE UNIQUE INDEX "attendance_sessions_course_offering_id_session_date_session_number_key" ON "attendance_sessions"("course_offering_id", "session_date", "session_number");
CREATE UNIQUE INDEX "attendance_sessions_id_course_offering_id_key" ON "attendance_sessions"("id", "course_offering_id");
CREATE INDEX "attendance_sessions_course_offering_id_session_date_idx" ON "attendance_sessions"("course_offering_id", "session_date" DESC);

CREATE UNIQUE INDEX "attendance_records_enrollment_id_attendance_session_id_key" ON "attendance_records"("enrollment_id", "attendance_session_id");
CREATE INDEX "attendance_records_attendance_session_id_idx" ON "attendance_records"("attendance_session_id");
CREATE INDEX "attendance_records_enrollment_id_status_idx" ON "attendance_records"("enrollment_id", "status");

ALTER TABLE "assessments" ADD CONSTRAINT "assessments_course_offering_id_fkey" FOREIGN KEY ("course_offering_id") REFERENCES "course_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "assessment_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_created_by_teacher_id_fkey" FOREIGN KEY ("created_by_teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "student_assessment_marks" ADD CONSTRAINT "student_marks_enrollment_offering_fkey" FOREIGN KEY ("enrollment_id", "course_offering_id") REFERENCES "enrollments"("id", "course_offering_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "student_assessment_marks" ADD CONSTRAINT "student_marks_assessment_offering_fkey" FOREIGN KEY ("assessment_id", "course_offering_id") REFERENCES "assessments"("id", "course_offering_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "student_assessment_marks" ADD CONSTRAINT "student_assessment_marks_entered_by_id_fkey" FOREIGN KEY ("entered_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "student_assessment_marks" ADD CONSTRAINT "student_assessment_marks_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_course_offering_id_fkey" FOREIGN KEY ("course_offering_id") REFERENCES "course_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_conducted_by_teacher_id_fkey" FOREIGN KEY ("conducted_by_teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_enrollment_offering_fkey" FOREIGN KEY ("enrollment_id", "course_offering_id") REFERENCES "enrollments"("id", "course_offering_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_session_offering_fkey" FOREIGN KEY ("attendance_session_id", "course_offering_id") REFERENCES "attendance_sessions"("id", "course_offering_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
