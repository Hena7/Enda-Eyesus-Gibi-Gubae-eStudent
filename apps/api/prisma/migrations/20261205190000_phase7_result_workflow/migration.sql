-- Phase 7: Result Approval, Publication & Revision Workflow + Notifications

CREATE TYPE "SubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'REJECTED', 'APPROVED', 'PUBLISHED', 'SUPERSEDED');
CREATE TYPE "CourseResultStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'REJECTED', 'APPROVED', 'PUBLISHED');
CREATE TYPE "NotificationType" AS ENUM ('RESULT_PUBLISHED', 'RESULT_SUBMITTED', 'RESULT_REJECTED', 'ANNOUNCEMENT', 'ACCOUNT_SECURITY', 'SYSTEM');

CREATE TABLE "result_submissions" (
    "id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "grading_policy_version_id" UUID NOT NULL,
    "submission_number" INTEGER NOT NULL,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'DRAFT',
    "submitted_by_teacher_id" UUID,
    "submitted_at" TIMESTAMPTZ,
    "reviewed_by_admin_id" UUID,
    "reviewed_at" TIMESTAMPTZ,
    "rejection_reason" TEXT,
    "approved_at" TIMESTAMPTZ,
    "published_by_admin_id" UUID,
    "published_at" TIMESTAMPTZ,
    "snapshot_hash" CHAR(64),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "result_submissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "course_results" (
    "id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "grading_policy_version_id" UUID NOT NULL,
    "latest_submission_id" UUID,
    "status" "CourseResultStatus" NOT NULL DEFAULT 'DRAFT',
    "attendance_percentage" DECIMAL(5,2),
    "attendance_score" DECIMAL(6,2),
    "weighted_assessment_score" DECIMAL(6,2) NOT NULL,
    "final_numeric_score" DECIMAL(6,2) NOT NULL,
    "letter_grade" VARCHAR(16) NOT NULL,
    "grade_points" DECIMAL(4,2),
    "is_passed" BOOLEAN NOT NULL,
    "calculation_breakdown_json" JSONB NOT NULL,
    "is_locked" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ,
    "revision_number" INTEGER NOT NULL DEFAULT 1,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "course_results_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "result_submission_items" (
    "id" UUID NOT NULL,
    "result_submission_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "course_result_id" UUID NOT NULL,
    "frozen_assessment_marks_json" JSONB NOT NULL,
    "attendance_percentage" DECIMAL(5,2),
    "final_numeric_score" DECIMAL(6,2) NOT NULL,
    "letter_grade" VARCHAR(16) NOT NULL,
    "grade_points" DECIMAL(4,2),
    "is_passed" BOOLEAN NOT NULL,
    "calculation_breakdown_json" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "result_submission_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "result_revisions" (
    "id" UUID NOT NULL,
    "course_result_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "grading_policy_version_id" UUID NOT NULL,
    "previous_score" DECIMAL(6,2),
    "new_score" DECIMAL(6,2) NOT NULL,
    "previous_letter_grade" VARCHAR(16),
    "new_letter_grade" VARCHAR(16) NOT NULL,
    "previous_is_passed" BOOLEAN,
    "new_is_passed" BOOLEAN NOT NULL,
    "previous_breakdown_json" JSONB,
    "new_breakdown_json" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "approved_by_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "result_revisions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title_en" VARCHAR(200) NOT NULL,
    "title_am" VARCHAR(200) NOT NULL,
    "message_en" TEXT NOT NULL,
    "message_am" TEXT NOT NULL,
    "reference_type" VARCHAR(40),
    "reference_id" UUID,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "result_submissions_course_offering_id_submission_number_key" ON "result_submissions"("course_offering_id", "submission_number");
CREATE UNIQUE INDEX "result_submissions_active_lock_key" ON "result_submissions"("course_offering_id") WHERE "status" IN ('SUBMITTED', 'APPROVED');
CREATE INDEX "result_submissions_status_submitted_at_idx" ON "result_submissions"("status", "submitted_at" DESC);

CREATE UNIQUE INDEX "course_results_enrollment_id_key" ON "course_results"("enrollment_id");
CREATE INDEX "course_results_course_offering_id_status_idx" ON "course_results"("course_offering_id", "status");
CREATE INDEX "course_results_status_published_at_idx" ON "course_results"("status", "published_at");

CREATE UNIQUE INDEX "result_submission_items_result_submission_id_enrollment_id_key" ON "result_submission_items"("result_submission_id", "enrollment_id");

CREATE UNIQUE INDEX "result_revisions_course_result_id_revision_number_key" ON "result_revisions"("course_result_id", "revision_number");
CREATE INDEX "result_revisions_enrollment_id_created_at_idx" ON "result_revisions"("enrollment_id", "created_at" DESC);

CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at" DESC);

ALTER TABLE "result_submissions" ADD CONSTRAINT "result_submissions_course_offering_id_fkey" FOREIGN KEY ("course_offering_id") REFERENCES "course_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_submissions" ADD CONSTRAINT "result_submissions_grading_policy_version_id_fkey" FOREIGN KEY ("grading_policy_version_id") REFERENCES "grading_policy_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_submissions" ADD CONSTRAINT "result_submissions_submitted_by_teacher_id_fkey" FOREIGN KEY ("submitted_by_teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_submissions" ADD CONSTRAINT "result_submissions_reviewed_by_admin_id_fkey" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_submissions" ADD CONSTRAINT "result_submissions_published_by_admin_id_fkey" FOREIGN KEY ("published_by_admin_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "course_results" ADD CONSTRAINT "course_results_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "course_results" ADD CONSTRAINT "course_results_course_offering_id_fkey" FOREIGN KEY ("course_offering_id") REFERENCES "course_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "course_results" ADD CONSTRAINT "course_results_grading_policy_version_id_fkey" FOREIGN KEY ("grading_policy_version_id") REFERENCES "grading_policy_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "course_results" ADD CONSTRAINT "course_results_latest_submission_id_fkey" FOREIGN KEY ("latest_submission_id") REFERENCES "result_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "result_submission_items" ADD CONSTRAINT "result_submission_items_result_submission_id_fkey" FOREIGN KEY ("result_submission_id") REFERENCES "result_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_submission_items" ADD CONSTRAINT "result_submission_items_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_submission_items" ADD CONSTRAINT "result_submission_items_course_result_id_fkey" FOREIGN KEY ("course_result_id") REFERENCES "course_results"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "result_revisions" ADD CONSTRAINT "result_revisions_course_result_id_fkey" FOREIGN KEY ("course_result_id") REFERENCES "course_results"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_revisions" ADD CONSTRAINT "result_revisions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_revisions" ADD CONSTRAINT "result_revisions_grading_policy_version_id_fkey" FOREIGN KEY ("grading_policy_version_id") REFERENCES "grading_policy_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_revisions" ADD CONSTRAINT "result_revisions_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "result_revisions" ADD CONSTRAINT "result_revisions_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
