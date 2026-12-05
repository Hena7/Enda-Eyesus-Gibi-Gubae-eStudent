-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RoleCode" AS ENUM ('SUPER_ADMIN', 'TEACHER', 'STUDENT');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('PENDING_ACTIVATION', 'ACTIVE', 'INACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('am', 'en');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "StudentEnrollmentStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'GRADUATED', 'WITHDRAWN', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TeacherEmploymentStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AcademicYearStatus" AS ENUM ('PLANNED', 'ACTIVE', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SemesterStatus" AS ENUM ('PLANNED', 'ACTIVE', 'GRADING_OPEN', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CourseOfferingStatus" AS ENUM ('PLANNED', 'ACTIVE', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TeacherAssignmentRole" AS ENUM ('PRIMARY', 'CO_TEACHER');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('ENROLLED', 'DROPPED', 'COMPLETED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "AcademicHistoryAction" AS ENUM ('ADMITTED', 'PROMOTED', 'REPEATED', 'TRANSFERRED', 'GRADUATED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "AcademicHistoryStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'PROMOTED', 'RETAINED');

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "code" "RoleCode" NOT NULL,
    "name_en" VARCHAR(80) NOT NULL,
    "name_am" VARCHAR(80) NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "module" VARCHAR(40) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "phone" VARCHAR(32),
    "email" VARCHAR(255),
    "username" VARCHAR(64),
    "password_hash" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'PENDING_ACTIVATION',
    "preferred_locale" "Locale" NOT NULL DEFAULT 'am',
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "last_login_at" TIMESTAMPTZ,
    "activated_at" TIMESTAMPTZ,
    "deactivated_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name_en" VARCHAR(150) NOT NULL,
    "name_am" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programs" (
    "id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name_en" VARCHAR(150) NOT NULL,
    "name_am" VARCHAR(150) NOT NULL,
    "duration_years" INTEGER,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name_en" VARCHAR(100) NOT NULL,
    "name_am" VARCHAR(100) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "status" "AcademicYearStatus" NOT NULL DEFAULT 'PLANNED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "semesters" (
    "id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name_en" VARCHAR(100) NOT NULL,
    "name_am" VARCHAR(100) NOT NULL,
    "sequence_order" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "status" "SemesterStatus" NOT NULL DEFAULT 'PLANNED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "semesters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_levels" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "name_en" VARCHAR(100) NOT NULL,
    "name_am" VARCHAR(100) NOT NULL,
    "sequence_order" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "academic_levels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_groups" (
    "id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "academic_level_id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name_en" VARCHAR(120) NOT NULL,
    "name_am" VARCHAR(120) NOT NULL,
    "capacity" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "class_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "student_code" VARCHAR(40) NOT NULL,
    "first_name_en" VARCHAR(80) NOT NULL,
    "middle_name_en" VARCHAR(80),
    "last_name_en" VARCHAR(80) NOT NULL,
    "first_name_am" VARCHAR(80) NOT NULL,
    "middle_name_am" VARCHAR(80),
    "last_name_am" VARCHAR(80) NOT NULL,
    "gender" "Gender" NOT NULL,
    "date_of_birth" DATE,
    "phone" VARCHAR(32),
    "email" VARCHAR(255),
    "emergency_contact_name" VARCHAR(150),
    "emergency_contact_phone" VARCHAR(32),
    "photo_object_key" VARCHAR(255),
    "admission_date" DATE NOT NULL,
    "enrollment_status" "StudentEnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "current_program_id" UUID,
    "current_academic_level_id" UUID,
    "current_class_group_id" UUID,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teachers" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "teacher_code" VARCHAR(40) NOT NULL,
    "title_en" VARCHAR(40),
    "title_am" VARCHAR(40),
    "first_name_en" VARCHAR(80) NOT NULL,
    "middle_name_en" VARCHAR(80),
    "last_name_en" VARCHAR(80) NOT NULL,
    "first_name_am" VARCHAR(80) NOT NULL,
    "middle_name_am" VARCHAR(80),
    "last_name_am" VARCHAR(80) NOT NULL,
    "department_id" UUID,
    "specialization" VARCHAR(150),
    "phone" VARCHAR(32),
    "email" VARCHAR(255),
    "hire_date" DATE,
    "employment_status" "TeacherEmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_academic_histories" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "semester_id" UUID,
    "program_id" UUID NOT NULL,
    "academic_level_id" UUID NOT NULL,
    "class_group_id" UUID,
    "action_type" "AcademicHistoryAction" NOT NULL,
    "status" "AcademicHistoryStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "promoted_by_id" UUID,
    "effective_date" DATE NOT NULL,
    "remarks" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_academic_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "department_id" UUID,
    "program_id" UUID,
    "code" VARCHAR(30) NOT NULL,
    "title_en" VARCHAR(180) NOT NULL,
    "title_am" VARCHAR(180) NOT NULL,
    "credit_hours" DECIMAL(4,2),
    "description_en" TEXT,
    "description_am" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_offerings" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "semester_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "section_code" VARCHAR(16) NOT NULL DEFAULT 'A',
    "max_capacity" INTEGER,
    "status" "CourseOfferingStatus" NOT NULL DEFAULT 'PLANNED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "course_offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teacher_assignments" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "assignment_role" "TeacherAssignmentRole" NOT NULL DEFAULT 'PRIMARY',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "assigned_by_id" UUID NOT NULL,
    "assigned_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unassigned_at" TIMESTAMPTZ,

    CONSTRAINT "teacher_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollments" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "course_offering_id" UUID NOT NULL,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'ENROLLED',
    "enrolled_by_id" UUID,
    "enrolled_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dropped_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE INDEX "permissions_module_idx" ON "permissions"("module");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "users_status_role_id_idx" ON "users"("status", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");

-- CreateIndex
CREATE INDEX "departments_is_active_is_archived_idx" ON "departments"("is_active", "is_archived");

-- CreateIndex
CREATE UNIQUE INDEX "programs_code_key" ON "programs"("code");

-- CreateIndex
CREATE INDEX "programs_department_id_is_active_idx" ON "programs"("department_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "academic_years_code_key" ON "academic_years"("code");

-- CreateIndex
CREATE INDEX "academic_years_status_idx" ON "academic_years"("status");

-- CreateIndex
CREATE UNIQUE INDEX "semesters_academic_year_id_code_key" ON "semesters"("academic_year_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "semesters_academic_year_id_sequence_order_key" ON "semesters"("academic_year_id", "sequence_order");

-- CreateIndex
CREATE UNIQUE INDEX "academic_levels_program_id_code_key" ON "academic_levels"("program_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "academic_levels_program_id_sequence_order_key" ON "academic_levels"("program_id", "sequence_order");

-- CreateIndex
CREATE INDEX "class_groups_academic_year_id_academic_level_id_idx" ON "class_groups"("academic_year_id", "academic_level_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_groups_academic_year_id_program_id_academic_level_id__key" ON "class_groups"("academic_year_id", "program_id", "academic_level_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "students_user_id_key" ON "students"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "students_student_code_key" ON "students"("student_code");

-- CreateIndex
CREATE INDEX "students_enrollment_status_is_archived_idx" ON "students"("enrollment_status", "is_archived");

-- CreateIndex
CREATE INDEX "students_current_program_id_current_academic_level_id_idx" ON "students"("current_program_id", "current_academic_level_id");

-- CreateIndex
CREATE INDEX "students_last_name_en_first_name_en_idx" ON "students"("last_name_en", "first_name_en");

-- CreateIndex
CREATE INDEX "students_first_name_am_last_name_am_idx" ON "students"("first_name_am", "last_name_am");

-- CreateIndex
CREATE UNIQUE INDEX "teachers_user_id_key" ON "teachers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "teachers_teacher_code_key" ON "teachers"("teacher_code");

-- CreateIndex
CREATE INDEX "teachers_department_id_employment_status_idx" ON "teachers"("department_id", "employment_status");

-- CreateIndex
CREATE INDEX "student_academic_histories_student_id_effective_date_idx" ON "student_academic_histories"("student_id", "effective_date" DESC);

-- CreateIndex
CREATE INDEX "student_academic_histories_academic_year_id_program_id_acad_idx" ON "student_academic_histories"("academic_year_id", "program_id", "academic_level_id");

-- CreateIndex
CREATE UNIQUE INDEX "courses_code_key" ON "courses"("code");

-- CreateIndex
CREATE INDEX "courses_department_id_is_active_idx" ON "courses"("department_id", "is_active");

-- CreateIndex
CREATE INDEX "courses_program_id_idx" ON "courses"("program_id");

-- CreateIndex
CREATE INDEX "course_offerings_semester_id_status_idx" ON "course_offerings"("semester_id", "status");

-- CreateIndex
CREATE INDEX "course_offerings_class_group_id_idx" ON "course_offerings"("class_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_offerings_course_id_semester_id_class_group_id_secti_key" ON "course_offerings"("course_id", "semester_id", "class_group_id", "section_code");

-- CreateIndex
CREATE INDEX "teacher_assignments_teacher_id_is_active_idx" ON "teacher_assignments"("teacher_id", "is_active");

-- CreateIndex
CREATE INDEX "teacher_assignments_course_offering_id_is_active_idx" ON "teacher_assignments"("course_offering_id", "is_active");

-- CreateIndex
CREATE INDEX "enrollments_course_offering_id_status_idx" ON "enrollments"("course_offering_id", "status");

-- CreateIndex
CREATE INDEX "enrollments_student_id_status_idx" ON "enrollments"("student_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_student_id_course_offering_id_key" ON "enrollments"("student_id", "course_offering_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_id_course_offering_id_key" ON "enrollments"("id", "course_offering_id");

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "semesters" ADD CONSTRAINT "semesters_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_levels" ADD CONSTRAINT "academic_levels_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_academic_level_id_fkey" FOREIGN KEY ("academic_level_id") REFERENCES "academic_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_current_program_id_fkey" FOREIGN KEY ("current_program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_current_academic_level_id_fkey" FOREIGN KEY ("current_academic_level_id") REFERENCES "academic_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_current_class_group_id_fkey" FOREIGN KEY ("current_class_group_id") REFERENCES "class_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_academic_histories" ADD CONSTRAINT "student_academic_histories_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_academic_histories" ADD CONSTRAINT "student_academic_histories_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_academic_histories" ADD CONSTRAINT "student_academic_histories_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_academic_histories" ADD CONSTRAINT "student_academic_histories_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_academic_histories" ADD CONSTRAINT "student_academic_histories_academic_level_id_fkey" FOREIGN KEY ("academic_level_id") REFERENCES "academic_levels"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_academic_histories" ADD CONSTRAINT "student_academic_histories_class_group_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "class_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_academic_histories" ADD CONSTRAINT "student_academic_histories_promoted_by_id_fkey" FOREIGN KEY ("promoted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_class_group_id_fkey" FOREIGN KEY ("class_group_id") REFERENCES "class_groups"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_assignments" ADD CONSTRAINT "teacher_assignments_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_assignments" ADD CONSTRAINT "teacher_assignments_course_offering_id_fkey" FOREIGN KEY ("course_offering_id") REFERENCES "course_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_assignments" ADD CONSTRAINT "teacher_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_course_offering_id_fkey" FOREIGN KEY ("course_offering_id") REFERENCES "course_offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_enrolled_by_id_fkey" FOREIGN KEY ("enrolled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Additional PostgreSQL integrity constraints & partial unique indexes
ALTER TABLE "users"
  ADD CONSTRAINT "users_login_identifier_check"
  CHECK ("phone" IS NOT NULL OR "email" IS NOT NULL OR "username" IS NOT NULL);

CREATE UNIQUE INDEX "users_email_lower_unique"
  ON "users" (LOWER("email"))
  WHERE "email" IS NOT NULL;

CREATE UNIQUE INDEX "users_username_lower_unique"
  ON "users" (LOWER("username"))
  WHERE "username" IS NOT NULL;

ALTER TABLE "academic_years"
  ADD CONSTRAINT "academic_years_date_range_check"
  CHECK ("end_date" > "start_date");

CREATE UNIQUE INDEX "academic_years_single_current_unique"
  ON "academic_years" ("is_current")
  WHERE "is_current" = true;

ALTER TABLE "semesters"
  ADD CONSTRAINT "semesters_date_range_check"
  CHECK ("end_date" > "start_date");

CREATE UNIQUE INDEX "semesters_single_current_unique"
  ON "semesters" ("is_current")
  WHERE "is_current" = true;

CREATE UNIQUE INDEX "teacher_assignments_active_unique"
  ON "teacher_assignments" ("teacher_id", "course_offering_id")
  WHERE "is_active" = true;
