-- Phase 8: Student Portal Models (Certificate Templates, Certificates & Announcements)

CREATE TYPE "AnnouncementAudience" AS ENUM ('ALL', 'SUPER_ADMIN', 'TEACHER', 'STUDENT', 'PROGRAM', 'CLASS_GROUP', 'COURSE_OFFERING');
CREATE TYPE "AnnouncementPriority" AS ENUM ('NORMAL', 'IMPORTANT', 'URGENT');
CREATE TYPE "AnnouncementStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "CertificateTemplateType" AS ENUM ('COURSE_COMPLETION', 'LEVEL_COMPLETION', 'PROGRAM_GRADUATION', 'TRANSCRIPT');
CREATE TYPE "CertificateStatus" AS ENUM ('ISSUED', 'REVOKED');

CREATE TABLE "certificate_templates" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name_en" VARCHAR(150) NOT NULL,
    "name_am" VARCHAR(150) NOT NULL,
    "template_type" "CertificateTemplateType" NOT NULL,
    "layout_config_json" JSONB NOT NULL,
    "header_text_am" TEXT NOT NULL,
    "header_text_en" TEXT NOT NULL,
    "body_template_am" TEXT NOT NULL,
    "body_template_en" TEXT NOT NULL,
    "signatory_title_am" VARCHAR(120) NOT NULL,
    "signatory_title_en" VARCHAR(120) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "certificate_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "certificates" (
    "id" UUID NOT NULL,
    "certificate_number" VARCHAR(60) NOT NULL,
    "verification_token" VARCHAR(64) NOT NULL,
    "student_id" UUID NOT NULL,
    "template_id" UUID NOT NULL,
    "program_id" UUID,
    "academic_level_id" UUID,
    "course_offering_id" UUID,
    "issue_date" DATE NOT NULL,
    "status" "CertificateStatus" NOT NULL DEFAULT 'ISSUED',
    "revoked_at" TIMESTAMPTZ,
    "revoked_reason" TEXT,
    "issued_by_id" UUID NOT NULL,
    "snapshot_payload_json" JSONB NOT NULL,
    "pdf_object_key" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "certificates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "title_en" VARCHAR(200) NOT NULL,
    "title_am" VARCHAR(200) NOT NULL,
    "body_en" TEXT NOT NULL,
    "body_am" TEXT NOT NULL,
    "audience_type" "AnnouncementAudience" NOT NULL,
    "target_id" UUID,
    "priority" "AnnouncementPriority" NOT NULL DEFAULT 'NORMAL',
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'DRAFT',
    "published_by_id" UUID NOT NULL,
    "published_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "certificate_templates_code_key" ON "certificate_templates"("code");
CREATE UNIQUE INDEX "certificates_certificate_number_key" ON "certificates"("certificate_number");
CREATE UNIQUE INDEX "certificates_verification_token_key" ON "certificates"("verification_token");
CREATE INDEX "certificates_student_id_status_idx" ON "certificates"("student_id", "status");
CREATE INDEX "announcements_status_audience_type_published_at_idx" ON "announcements"("status", "audience_type", "published_at" DESC);

ALTER TABLE "certificate_templates" ADD CONSTRAINT "certificate_templates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "certificates" ADD CONSTRAINT "certificates_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "certificate_templates"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_academic_level_id_fkey" FOREIGN KEY ("academic_level_id") REFERENCES "academic_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_course_offering_id_fkey" FOREIGN KEY ("course_offering_id") REFERENCES "course_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "announcements" ADD CONSTRAINT "announcements_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
