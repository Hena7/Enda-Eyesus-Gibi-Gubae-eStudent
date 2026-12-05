# Entity Relationship Diagrams (ERD) — eStudent

**Document Status:** Phase 1 Data Model Visualization (Pending Review & Approval)  
**Source Schema:** [DATABASE_DESIGN.md](./DATABASE_DESIGN.md)

---

## 1. End-to-End Core Domain Overview

```mermaid
erDiagram
    Role ||--o{ User : "assigned to"
    Role ||--o{ RolePermission : "grants"
    Permission ||--o{ RolePermission : "included in"

    User ||--o| Student : "student profile"
    User ||--o| Teacher : "teacher profile"
    User ||--o{ RefreshSession : "owns"
    User ||--o{ ActivationCode : "activated via"
    User ||--o{ PasswordResetToken : "resets via"

    Department ||--o{ Program : "contains"
    Department ||--o{ Teacher : "employs"
    Department ||--o{ Course : "offers"

    Program ||--o{ AcademicLevel : "defines"
    Program ||--o{ ClassGroup : "organizes"
    AcademicYear ||--o{ Semester : "contains"
    AcademicYear ||--o{ ClassGroup : "scopes"
    AcademicLevel ||--o{ ClassGroup : "categorizes"

    Student ||--o{ StudentAcademicHistory : "tracks placement"
    Student ||--o{ Enrollment : "enrolls in"
    Student ||--o{ Certificate : "awarded"

    Course ||--o{ CourseOffering : "instantiated as"
    Semester ||--o{ CourseOffering : "schedules"
    ClassGroup ||--o{ CourseOffering : "receives"

    Teacher ||--o{ TeacherAssignment : "teaches"
    CourseOffering ||--o{ TeacherAssignment : "staffed by"
    CourseOffering ||--o{ Enrollment : "registers"

    CourseOffering ||--o{ AttendanceSession : "holds"
    AttendanceSession ||--o{ AttendanceRecord : "records"
    Enrollment ||--o{ AttendanceRecord : "tracks"

    CourseOffering ||--o{ Assessment : "evaluates via"
    AssessmentCategory ||--o{ Assessment : "categorizes"
    Assessment ||--o{ StudentAssessmentMark : "scores"
    Enrollment ||--o{ StudentAssessmentMark : "earns"

    GradingPolicy ||--o{ GradingPolicyVersion : "versions"
    GradingPolicyVersion ||--o{ AssessmentWeight : "weights"
    GradingPolicyVersion ||--o{ GradeScale : "maps"
    GradingPolicyVersion ||--o{ CourseOffering : "governs"

    CourseOffering ||--o{ ResultSubmission : "submits"
    ResultSubmission ||--o{ ResultSubmissionItem : "freezes"
    Enrollment ||--o| CourseResult : "produces"
    CourseResult ||--o{ ResultRevision : "audits"
```

---

## 2. Identity, Access Control & People Sub-Diagram

```mermaid
erDiagram
    Role {
        uuid id PK
        enum code UK
        string name_en
        string name_am
        boolean is_system
    }
    Permission {
        uuid id PK
        string code UK
        string module
    }
    RolePermission {
        uuid id PK
        uuid role_id FK
        uuid permission_id FK
    }
    User {
        uuid id PK
        uuid role_id FK
        string phone UK
        string email UK
        string password_hash
        enum status
        enum preferred_locale
        int token_version
    }
    ActivationCode {
        uuid id PK
        uuid user_id FK
        string code_hash
        timestamptz expires_at
        timestamptz used_at
        int attempts
    }
    RefreshSession {
        uuid id PK
        uuid user_id FK
        uuid token_family_id
        string token_hash UK
        timestamptz expires_at
        timestamptz revoked_at
    }
    PasswordResetToken {
        uuid id PK
        uuid user_id FK
        string token_hash UK
        uuid issued_by_admin_id FK
        timestamptz expires_at
        timestamptz used_at
    }
    Student {
        uuid id PK
        uuid user_id FK
        string student_code UK
        string first_name_en
        string first_name_am
        enum enrollment_status
        uuid current_program_id FK
        uuid current_academic_level_id FK
        uuid current_class_group_id FK
        boolean is_archived
    }
    Teacher {
        uuid id PK
        uuid user_id FK
        string teacher_code UK
        string first_name_en
        string first_name_am
        uuid department_id FK
        enum employment_status
        boolean is_archived
    }
    StudentAcademicHistory {
        uuid id PK
        uuid student_id FK
        uuid academic_year_id FK
        uuid semester_id FK
        uuid program_id FK
        uuid academic_level_id FK
        uuid class_group_id FK
        enum action_type
        enum status
        date effective_date
    }

    Role ||--o{ User : "has"
    Role ||--o{ RolePermission : "has"
    Permission ||--o{ RolePermission : "mapped"
    User ||--o{ ActivationCode : "uses"
    User ||--o{ RefreshSession : "maintains"
    User ||--o{ PasswordResetToken : "receives"
    User ||--o| Student : "profile"
    User ||--o| Teacher : "profile"
    Student ||--o{ StudentAcademicHistory : "archives"
```

---

## 3. Academic Structure & Course Delivery Sub-Diagram

```mermaid
erDiagram
    Department {
        uuid id PK
        string code UK
        string name_en
        string name_am
        boolean is_archived
    }
    Program {
        uuid id PK
        uuid department_id FK
        string code UK
        string name_en
        string name_am
        int duration_years
    }
    AcademicYear {
        uuid id PK
        string code UK
        string name_en
        string name_am
        date start_date
        date end_date
        boolean is_current
        enum status
    }
    Semester {
        uuid id PK
        uuid academic_year_id FK
        string code
        int sequence_order
        date start_date
        date end_date
        boolean is_current
        enum status
    }
    AcademicLevel {
        uuid id PK
        uuid program_id FK
        string code
        int sequence_order
        string name_en
        string name_am
    }
    ClassGroup {
        uuid id PK
        uuid academic_year_id FK
        uuid program_id FK
        uuid academic_level_id FK
        string code
        string name_en
        string name_am
        int capacity
    }
    Course {
        uuid id PK
        uuid department_id FK
        uuid program_id FK
        string code UK
        string title_en
        string title_am
        decimal credit_hours
    }
    CourseOffering {
        uuid id PK
        uuid course_id FK
        uuid semester_id FK
        uuid class_group_id FK
        string section_code
        uuid grading_policy_version_id FK
        enum status
    }
    TeacherAssignment {
        uuid id PK
        uuid teacher_id FK
        uuid course_offering_id FK
        enum assignment_role
        boolean is_active
    }
    Enrollment {
        uuid id PK
        uuid student_id FK
        uuid course_offering_id FK
        enum status
        timestamptz enrolled_at
    }

    Department ||--o{ Program : "contains"
    Department ||--o{ Course : "owns"
    Program ||--o{ AcademicLevel : "has"
    Program ||--o{ ClassGroup : "has"
    AcademicYear ||--o{ Semester : "has"
    AcademicYear ||--o{ ClassGroup : "has"
    AcademicLevel ||--o{ ClassGroup : "groups"
    Course ||--o{ CourseOffering : "scheduled as"
    Semester ||--o{ CourseOffering : "hosts"
    ClassGroup ||--o{ CourseOffering : "assigned to"
    CourseOffering ||--o{ TeacherAssignment : "assigned"
    CourseOffering ||--o{ Enrollment : "contains"
```

---

## 4. Attendance, Assessment, Configurable Grading & Results Sub-Diagram

```mermaid
erDiagram
    CourseOffering ||--o{ AttendanceSession : "sessions"
    CourseOffering ||--o{ Assessment : "assessments"
    CourseOffering ||--o{ ResultSubmission : "submissions"
    Enrollment ||--o{ AttendanceRecord : "attendance"
    AttendanceSession ||--o{ AttendanceRecord : "records"
    AssessmentCategory ||--o{ Assessment : "types"
    Assessment ||--o{ StudentAssessmentMark : "marks"
    Enrollment ||--o{ StudentAssessmentMark : "receives"

    GradingPolicy ||--o{ GradingPolicyVersion : "versions"
    GradingPolicyVersion ||--o{ AssessmentWeight : "defines"
    AssessmentCategory ||--o{ AssessmentWeight : "weighted by"
    GradingPolicyVersion ||--o{ GradeScale : "boundaries"
    GradingPolicyVersion ||--o{ ResultSubmission : "calculates"

    ResultSubmission ||--o{ ResultSubmissionItem : "freezes"
    Enrollment ||--o| CourseResult : "final result"
    ResultSubmission ||--o{ CourseResult : "produces"
    GradingPolicyVersion ||--o{ CourseResult : "pinned version"
    CourseResult ||--o{ ResultRevision : "revision log"

    AttendanceSession {
        uuid id PK
        uuid course_offering_id FK
        date session_date
        int session_number
        enum status
    }
    AttendanceRecord {
        uuid id PK
        uuid course_offering_id FK
        uuid attendance_session_id FK
        uuid enrollment_id FK
        enum status
    }
    AssessmentCategory {
        uuid id PK
        string code UK
        string name_en
        string name_am
    }
    Assessment {
        uuid id PK
        uuid course_offering_id FK
        uuid category_id FK
        string title_en
        decimal max_score
        boolean is_locked
    }
    StudentAssessmentMark {
        uuid id PK
        uuid course_offering_id FK
        uuid enrollment_id FK
        uuid assessment_id FK
        decimal raw_score
        enum status
        int version
    }
    GradingPolicy {
        uuid id PK
        string code UK
        enum scope_type
        boolean is_active
    }
    GradingPolicyVersion {
        uuid id PK
        uuid policy_id FK
        int version
        enum status
        enum rounding_mode
        int rounding_precision
        enum missing_mark_rule
        decimal pass_threshold_percentage
        boolean attendance_enabled
        decimal attendance_weight_percentage
        boolean is_immutable
    }
    AssessmentWeight {
        uuid id PK
        uuid policy_version_id FK
        uuid category_id FK
        decimal weight_percentage
        int drop_lowest_count
    }
    GradeScale {
        uuid id PK
        uuid policy_version_id FK
        string letter_grade
        decimal min_percentage
        decimal max_percentage
        decimal grade_points
        boolean is_passing
    }
    ResultSubmission {
        uuid id PK
        uuid course_offering_id FK
        uuid grading_policy_version_id FK
        int submission_number
        enum status
        string snapshot_hash
        int version
    }
    ResultSubmissionItem {
        uuid id PK
        uuid result_submission_id FK
        uuid enrollment_id FK
        uuid course_result_id FK
        jsonb frozen_assessment_marks_json
        decimal final_numeric_score
        string letter_grade
        boolean is_passed
    }
    CourseResult {
        uuid id PK
        uuid enrollment_id UK
        uuid course_offering_id FK
        uuid grading_policy_version_id FK
        uuid latest_submission_id FK
        enum status
        decimal final_numeric_score
        string letter_grade
        boolean is_passed
        jsonb calculation_breakdown_json
        int revision_number
        int version
    }
    ResultRevision {
        uuid id PK
        uuid course_result_id FK
        uuid enrollment_id FK
        int revision_number
        decimal previous_score
        decimal new_score
        string previous_letter_grade
        string new_letter_grade
        text reason
        uuid requested_by_id FK
        uuid approved_by_id FK
    }
```

---

## 5. Certificates, Communication & Governance Sub-Diagram

```mermaid
erDiagram
    CertificateTemplate ||--o{ Certificate : "renders"
    Student ||--o{ Certificate : "holds"
    User ||--o{ Notification : "receives"
    User ||--o{ Announcement : "publishes"
    User ||--o{ AuditLog : "triggers"

    CertificateTemplate {
        uuid id PK
        string code UK
        enum template_type
        jsonb layout_config_json
    }
    Certificate {
        uuid id PK
        string certificate_number UK
        string verification_token UK
        uuid student_id FK
        uuid template_id FK
        date issue_date
        enum status
        jsonb snapshot_payload_json
    }
    Announcement {
        uuid id PK
        string title_en
        string title_am
        enum audience_type
        enum priority
        enum status
        timestamptz published_at
    }
    Notification {
        uuid id PK
        uuid user_id FK
        enum type
        string title_en
        string title_am
        boolean is_read
    }
    SystemSetting {
        uuid id PK
        string key UK
        jsonb value_json
        enum category
    }
    AuditLog {
        uuid id PK
        uuid actor_user_id FK
        string action
        string entity_type
        string entity_id
        jsonb before_json
        jsonb after_json
        timestamptz created_at
    }
    BackupRecord {
        uuid id PK
        enum backup_type
        string checksum_sha256
        bigint size_bytes
        enum status
        timestamptz restore_tested_at
    }
```
