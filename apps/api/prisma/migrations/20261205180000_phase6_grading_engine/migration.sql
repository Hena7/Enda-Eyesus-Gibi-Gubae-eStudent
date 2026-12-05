-- Phase 6: Configurable Grading Engine Schema

CREATE TYPE "GradingScopeType" AS ENUM ('INSTITUTION', 'PROGRAM', 'COURSE');
CREATE TYPE "PolicyVersionStatus" AS ENUM ('DRAFT', 'ACTIVE', 'RETIRED');
CREATE TYPE "RoundingMode" AS ENUM ('HALF_UP', 'HALF_EVEN', 'FLOOR', 'CEILING');
CREATE TYPE "MissingMarkRule" AS ENUM ('ZERO', 'PRORATE', 'INCOMPLETE_FAIL');

CREATE TABLE "grading_policies" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name_en" VARCHAR(150) NOT NULL,
    "name_am" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "scope_type" "GradingScopeType" NOT NULL DEFAULT 'INSTITUTION',
    "program_id" UUID,
    "course_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "grading_policies_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "grading_policy_versions" (
    "id" UUID NOT NULL,
    "policy_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "PolicyVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "require_weights_sum_100" BOOLEAN NOT NULL DEFAULT true,
    "rounding_mode" "RoundingMode" NOT NULL DEFAULT 'HALF_UP',
    "rounding_precision" INTEGER NOT NULL DEFAULT 2,
    "missing_mark_rule" "MissingMarkRule" NOT NULL DEFAULT 'ZERO',
    "pass_threshold_percentage" DECIMAL(5,2) NOT NULL,
    "attendance_enabled" BOOLEAN NOT NULL DEFAULT false,
    "attendance_weight_percentage" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "attendance_min_required_percentage" DECIMAL(5,2),
    "attendance_excused_as_present" BOOLEAN NOT NULL DEFAULT true,
    "attendance_late_weight" DECIMAL(3,2) NOT NULL DEFAULT 0.50,
    "gpa_scale_enabled" BOOLEAN NOT NULL DEFAULT false,
    "gpa_scale_max" DECIMAL(4,2),
    "is_immutable" BOOLEAN NOT NULL DEFAULT false,
    "activated_by_id" UUID,
    "activated_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "grading_policy_versions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "grading_policy_versions_pass_threshold_check" CHECK ("pass_threshold_percentage" >= 0 AND "pass_threshold_percentage" <= 100),
    CONSTRAINT "grading_policy_versions_precision_check" CHECK ("rounding_precision" >= 0 AND "rounding_precision" <= 2),
    CONSTRAINT "grading_policy_versions_attendance_weight_check" CHECK ("attendance_weight_percentage" >= 0 AND "attendance_weight_percentage" <= 100),
    CONSTRAINT "grading_policy_versions_late_weight_check" CHECK ("attendance_late_weight" >= 0 AND "attendance_late_weight" <= 1)
);

CREATE TABLE "assessment_weights" (
    "id" UUID NOT NULL,
    "policy_version_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "weight_percentage" DECIMAL(5,2) NOT NULL,
    "min_assessments_count" INTEGER NOT NULL DEFAULT 0,
    "drop_lowest_count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "assessment_weights_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "assessment_weights_percentage_check" CHECK ("weight_percentage" >= 0 AND "weight_percentage" <= 100)
);

CREATE TABLE "grade_scales" (
    "id" UUID NOT NULL,
    "policy_version_id" UUID NOT NULL,
    "letter_grade" VARCHAR(16) NOT NULL,
    "label_en" VARCHAR(60),
    "label_am" VARCHAR(60),
    "min_percentage" DECIMAL(5,2) NOT NULL,
    "max_percentage" DECIMAL(5,2) NOT NULL,
    "grade_points" DECIMAL(4,2),
    "is_passing" BOOLEAN NOT NULL,
    "sequence_order" INTEGER NOT NULL,

    CONSTRAINT "grade_scales_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "grade_scales_range_check" CHECK ("max_percentage" >= "min_percentage")
);

ALTER TABLE "course_offerings" ADD COLUMN "grading_policy_version_id" UUID;

CREATE UNIQUE INDEX "grading_policies_code_key" ON "grading_policies"("code");
CREATE INDEX "grading_policies_scope_type_is_active_idx" ON "grading_policies"("scope_type", "is_active");

CREATE UNIQUE INDEX "grading_policy_versions_policy_id_version_key" ON "grading_policy_versions"("policy_id", "version");
CREATE UNIQUE INDEX "grading_policy_versions_policy_id_active_key" ON "grading_policy_versions"("policy_id") WHERE "status" = 'ACTIVE';

CREATE UNIQUE INDEX "assessment_weights_policy_version_id_category_id_key" ON "assessment_weights"("policy_version_id", "category_id");
CREATE UNIQUE INDEX "grade_scales_policy_version_id_letter_grade_key" ON "grade_scales"("policy_version_id", "letter_grade");

ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_grading_policy_version_id_fkey" FOREIGN KEY ("grading_policy_version_id") REFERENCES "grading_policy_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "grading_policies" ADD CONSTRAINT "grading_policies_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grading_policies" ADD CONSTRAINT "grading_policies_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grading_policies" ADD CONSTRAINT "grading_policies_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "grading_policy_versions" ADD CONSTRAINT "grading_policy_versions_policy_id_fkey" FOREIGN KEY ("policy_id") REFERENCES "grading_policies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "grading_policy_versions" ADD CONSTRAINT "grading_policy_versions_activated_by_id_fkey" FOREIGN KEY ("activated_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "assessment_weights" ADD CONSTRAINT "assessment_weights_policy_version_id_fkey" FOREIGN KEY ("policy_version_id") REFERENCES "grading_policy_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assessment_weights" ADD CONSTRAINT "assessment_weights_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "assessment_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "grade_scales" ADD CONSTRAINT "grade_scales_policy_version_id_fkey" FOREIGN KEY ("policy_version_id") REFERENCES "grading_policy_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
