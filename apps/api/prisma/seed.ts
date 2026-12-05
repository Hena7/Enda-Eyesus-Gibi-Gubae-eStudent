import {
  AcademicHistoryAction,
  AcademicHistoryStatus,
  AcademicYearStatus,
  CourseOfferingStatus,
  EnrollmentStatus,
  Gender,
  Locale,
  PrismaClient,
  RoleCode,
  SemesterStatus,
  StudentEnrollmentStatus,
  TeacherAssignmentRole,
  TeacherEmploymentStatus,
  UserStatus,
} from '@prisma/client';

import { hashPassword, hashSecretToken } from '../src/common/utils/crypto.util';

const prisma = new PrismaClient();

const BASE_PERMISSIONS = [
  { code: 'settings:manage', module: 'operations', description: 'Manage institutional settings' },
  { code: 'users:manage', module: 'identity', description: 'Create and manage user accounts' },
  { code: 'students:manage', module: 'people', description: 'Manage student profiles and history' },
  { code: 'teachers:manage', module: 'people', description: 'Manage teacher profiles' },
  { code: 'academics:manage', module: 'academics', description: 'Configure academic structure' },
  { code: 'offerings:manage', module: 'delivery', description: 'Manage offerings and assignments' },
  { code: 'enrollments:manage', module: 'delivery', description: 'Manage student enrollments' },
  { code: 'attendance:write', module: 'attendance', description: 'Record offering attendance' },
  {
    code: 'assessments:manage',
    module: 'assessment',
    description: 'Create and manage assessments',
  },
  { code: 'marks:write', module: 'assessment', description: 'Enter and edit student marks' },
  { code: 'grading_policies:manage', module: 'grading', description: 'Configure grading policies' },
  { code: 'results:submit', module: 'grading', description: 'Submit course results for review' },
  {
    code: 'results:review',
    module: 'grading',
    description: 'Approve or reject result submissions',
  },
  { code: 'results:publish', module: 'grading', description: 'Publish approved course results' },
  {
    code: 'reports:institution',
    module: 'presentation',
    description: 'Generate institution reports',
  },
  { code: 'reports:course', module: 'presentation', description: 'View assigned course reports' },
  { code: 'student_portal:read_self', module: 'student', description: 'Read own student portal' },
] as const;

const TEACHER_PERMISSION_CODES = [
  'attendance:write',
  'assessments:manage',
  'marks:write',
  'results:submit',
  'reports:course',
] as const;

const STUDENT_PERMISSION_CODES = ['student_portal:read_self'] as const;

/**
 * Seeds foundational reference roles, configurable sample structures,
 * and strictly fictional development users (no real student records).
 */
async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development seed script must not run directly in production.');
  }

  // 1. Seed Roles
  const roleDefinitions: Array<{
    code: RoleCode;
    nameEn: string;
    nameAm: string;
    description: string;
  }> = [
    {
      code: RoleCode.SUPER_ADMIN,
      nameEn: 'Super Admin',
      nameAm: 'ዋና አስተዳዳሪ',
      description: 'Full institutional configuration, approval, publication, and audit access',
    },
    {
      code: RoleCode.TEACHER,
      nameEn: 'Teacher',
      nameAm: 'መምህር',
      description:
        'Assigned course offerings, attendance, assessments, marks, and result submission',
    },
    {
      code: RoleCode.STUDENT,
      nameEn: 'Student',
      nameAm: 'ተማሪ',
      description: 'Self-service portal for courses, attendance, and published results',
    },
  ];

  const rolesByCode = new Map<RoleCode, string>();
  for (const roleDef of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { code: roleDef.code },
      update: {
        nameEn: roleDef.nameEn,
        nameAm: roleDef.nameAm,
        description: roleDef.description,
      },
      create: roleDef,
    });
    rolesByCode.set(roleDef.code, role.id);
  }

  // 2. Seed Permissions and RolePermission mappings
  const permissionsByCode = new Map<string, string>();
  for (const permDef of BASE_PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where: { code: permDef.code },
      update: { module: permDef.module, description: permDef.description },
      create: permDef,
    });
    permissionsByCode.set(permDef.code, perm.id);
  }

  const grantPermissions = async (roleCode: RoleCode, codes: readonly string[]) => {
    const roleId = rolesByCode.get(roleCode);
    if (!roleId) return;
    for (const code of codes) {
      const permissionId = permissionsByCode.get(code);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId } },
        update: {},
        create: { roleId, permissionId },
      });
    }
  };

  await grantPermissions(
    RoleCode.SUPER_ADMIN,
    BASE_PERMISSIONS.map((p) => p.code),
  );
  await grantPermissions(RoleCode.TEACHER, TEACHER_PERMISSION_CODES);
  await grantPermissions(RoleCode.STUDENT, STUDENT_PERMISSION_CODES);

  // 3. Seed Fictional Super Admin User (passwordHash remains null unless SEED_ADMIN_PASSWORD env is set)
  const adminRoleId = rolesByCode.get(RoleCode.SUPER_ADMIN);
  const teacherRoleId = rolesByCode.get(RoleCode.TEACHER);
  const studentRoleId = rolesByCode.get(RoleCode.STUDENT);
  if (!adminRoleId || !teacherRoleId || !studentRoleId) {
    throw new Error('Failed to initialize core system roles.');
  }

  const optionalAdminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
  const hashedAdminPassword = optionalAdminPassword
    ? await hashPassword(optionalAdminPassword)
    : null;

  const seedAdmin = await prisma.user.upsert({
    where: { username: 'dev.admin.fictional' },
    update: hashedAdminPassword
      ? {
          passwordHash: hashedAdminPassword,
          status: UserStatus.ACTIVE,
          activatedAt: new Date(),
        }
      : {},
    create: {
      roleId: adminRoleId,
      username: 'dev.admin.fictional',
      email: 'admin.fictional@estudent.invalid',
      phone: '+251900000001',
      passwordHash: hashedAdminPassword,
      status: hashedAdminPassword ? UserStatus.ACTIVE : UserStatus.PENDING_ACTIVATION,
      activatedAt: hashedAdminPassword ? new Date() : null,
      preferredLocale: Locale.am,
    },
  });

  const optionalActivationCode = process.env.SEED_ADMIN_ACTIVATION_CODE?.trim().toUpperCase();
  if (
    optionalActivationCode &&
    !hashedAdminPassword &&
    seedAdmin.status === UserStatus.PENDING_ACTIVATION
  ) {
    const pepper =
      process.env.TOKEN_HASH_PEPPER ?? 'estudent-dev-only-token-pepper-change-in-production-32b';
    await prisma.activationCode.create({
      data: {
        userId: seedAdmin.id,
        codeHash: hashSecretToken(optionalActivationCode, pepper),
        expiresAt: new Date(Date.now() + 72 * 60 * 60 * 1000),
        createdById: seedAdmin.id,
      },
    });
  }

  // 4. Seed Sample Configurable Academic Structure (fictional development placeholders)
  const deptDoctrine = await prisma.department.upsert({
    where: { code: 'DOCTRINE' },
    update: {},
    create: {
      code: 'DOCTRINE',
      nameEn: 'Biblical & Doctrinal Studies',
      nameAm: 'የመጽሐፍ ቅዱስና ትምህርተ ሃይማኖት ክፍል',
      description: 'Fictional sample department for local development',
    },
  });

  const deptLanguage = await prisma.department.upsert({
    where: { code: 'GEEZ-LIT' },
    update: {},
    create: {
      code: 'GEEZ-LIT',
      nameEn: "Ge'ez & Liturgical Arts",
      nameAm: 'የግዕዝና ቅዱሳት ጥበባት ክፍል',
      description: 'Fictional sample department for local development',
    },
  });

  const programRegular = await prisma.program.upsert({
    where: { code: 'REG-CERT' },
    update: {},
    create: {
      departmentId: deptDoctrine.id,
      code: 'REG-CERT',
      nameEn: 'Regular Spiritual Curriculum',
      nameAm: 'መደበኛ ሥርዓተ ትምህርት',
      durationYears: 3,
      description: 'Sample configurable program',
    },
  });

  const level1 = await prisma.academicLevel.upsert({
    where: { programId_code: { programId: programRegular.id, code: 'LVL-1' } },
    update: {},
    create: {
      programId: programRegular.id,
      code: 'LVL-1',
      nameEn: 'Year 1 Foundation',
      nameAm: '፩ኛ ዓመት መሠረታዊ',
      sequenceOrder: 1,
    },
  });

  await prisma.academicLevel.upsert({
    where: { programId_code: { programId: programRegular.id, code: 'LVL-2' } },
    update: {},
    create: {
      programId: programRegular.id,
      code: 'LVL-2',
      nameEn: 'Year 2 Intermediate',
      nameAm: '፪ኛ ዓመት መካከለኛ',
      sequenceOrder: 2,
    },
  });

  const academicYear = await prisma.academicYear.upsert({
    where: { code: 'AY-DEV-2026' },
    update: {},
    create: {
      code: 'AY-DEV-2026',
      nameEn: '2026/2027 Sample Academic Year',
      nameAm: '2019 ዓ.ም. (ናሙና የትምህርት ዘመን)',
      startDate: new Date('2026-09-14T00:00:00Z'),
      endDate: new Date('2027-06-30T00:00:00Z'),
      isCurrent: true,
      status: AcademicYearStatus.ACTIVE,
    },
  });

  const semester1 = await prisma.semester.upsert({
    where: { academicYearId_code: { academicYearId: academicYear.id, code: 'SEM-1' } },
    update: {},
    create: {
      academicYearId: academicYear.id,
      code: 'SEM-1',
      nameEn: 'First Semester',
      nameAm: 'አንደኛ መንፈቀ ዓመት',
      sequenceOrder: 1,
      startDate: new Date('2026-09-14T00:00:00Z'),
      endDate: new Date('2027-01-30T00:00:00Z'),
      isCurrent: true,
      status: SemesterStatus.ACTIVE,
    },
  });

  await prisma.semester.upsert({
    where: { academicYearId_code: { academicYearId: academicYear.id, code: 'SEM-2' } },
    update: {},
    create: {
      academicYearId: academicYear.id,
      code: 'SEM-2',
      nameEn: 'Second Semester',
      nameAm: 'ሁለተኛ መንፈቀ ዓመት',
      sequenceOrder: 2,
      startDate: new Date('2027-02-15T00:00:00Z'),
      endDate: new Date('2027-06-30T00:00:00Z'),
      isCurrent: false,
      status: SemesterStatus.PLANNED,
    },
  });

  const classGroupA = await prisma.classGroup.upsert({
    where: {
      academicYearId_programId_academicLevelId_code: {
        academicYearId: academicYear.id,
        programId: programRegular.id,
        academicLevelId: level1.id,
        code: 'GRP-A',
      },
    },
    update: {},
    create: {
      academicYearId: academicYear.id,
      programId: programRegular.id,
      academicLevelId: level1.id,
      code: 'GRP-A',
      nameEn: 'Year 1 Group A',
      nameAm: '፩ኛ ዓመት ምድብ ሀ',
      capacity: 45,
    },
  });

  // 5. Seed Sample Courses & Offerings
  const courseDoctrine = await prisma.course.upsert({
    where: { code: 'DOCT-101' },
    update: {},
    create: {
      departmentId: deptDoctrine.id,
      programId: programRegular.id,
      code: 'DOCT-101',
      titleEn: 'Introduction to Christian Doctrine',
      titleAm: 'መሠረታዊ ትምህርተ ሃይማኖት',
      creditHours: '3.00',
    },
  });

  const courseGeez = await prisma.course.upsert({
    where: { code: 'GEEZ-101' },
    update: {},
    create: {
      departmentId: deptLanguage.id,
      programId: programRegular.id,
      code: 'GEEZ-101',
      titleEn: "Introductory Ge'ez Reading",
      titleAm: 'መሠረታዊ የግዕዝ ንባብ',
      creditHours: '2.00',
    },
  });

  const offeringDoctrine = await prisma.courseOffering.upsert({
    where: {
      courseId_semesterId_classGroupId_sectionCode: {
        courseId: courseDoctrine.id,
        semesterId: semester1.id,
        classGroupId: classGroupA.id,
        sectionCode: 'A',
      },
    },
    update: {},
    create: {
      courseId: courseDoctrine.id,
      semesterId: semester1.id,
      classGroupId: classGroupA.id,
      sectionCode: 'A',
      maxCapacity: 45,
      status: CourseOfferingStatus.ACTIVE,
    },
  });

  const offeringGeez = await prisma.courseOffering.upsert({
    where: {
      courseId_semesterId_classGroupId_sectionCode: {
        courseId: courseGeez.id,
        semesterId: semester1.id,
        classGroupId: classGroupA.id,
        sectionCode: 'A',
      },
    },
    update: {},
    create: {
      courseId: courseGeez.id,
      semesterId: semester1.id,
      classGroupId: classGroupA.id,
      sectionCode: 'A',
      maxCapacity: 45,
      status: CourseOfferingStatus.ACTIVE,
    },
  });

  // 6. Seed Fictional Teachers & Assignments
  const teacherSeeds = [
    {
      username: 'dev.teacher1.fictional',
      phone: '+251900000101',
      teacherCode: 'TCH-DEV-001',
      titleEn: 'Memhir',
      titleAm: 'መምህር',
      firstNameEn: 'Fictional',
      lastNameEn: 'InstructorOne',
      firstNameAm: 'ናሙና',
      lastNameAm: 'መምህር አንድ',
      departmentId: deptDoctrine.id,
      offeringId: offeringDoctrine.id,
    },
    {
      username: 'dev.teacher2.fictional',
      phone: '+251900000102',
      teacherCode: 'TCH-DEV-002',
      titleEn: 'Deacon',
      titleAm: 'ዲያቆን',
      firstNameEn: 'Fictional',
      lastNameEn: 'InstructorTwo',
      firstNameAm: 'ናሙና',
      lastNameAm: 'መምህር ሁለት',
      departmentId: deptLanguage.id,
      offeringId: offeringGeez.id,
    },
  ];

  for (const t of teacherSeeds) {
    const user = await prisma.user.upsert({
      where: { username: t.username },
      update: {},
      create: {
        roleId: teacherRoleId,
        username: t.username,
        phone: t.phone,
        passwordHash: null,
        status: UserStatus.PENDING_ACTIVATION,
        preferredLocale: Locale.am,
      },
    });

    const teacher = await prisma.teacher.upsert({
      where: { teacherCode: t.teacherCode },
      update: {},
      create: {
        userId: user.id,
        teacherCode: t.teacherCode,
        titleEn: t.titleEn,
        titleAm: t.titleAm,
        firstNameEn: t.firstNameEn,
        lastNameEn: t.lastNameEn,
        firstNameAm: t.firstNameAm,
        lastNameAm: t.lastNameAm,
        departmentId: t.departmentId,
        employmentStatus: TeacherEmploymentStatus.ACTIVE,
      },
    });

    const existingAssignment = await prisma.teacherAssignment.findFirst({
      where: {
        teacherId: teacher.id,
        courseOfferingId: t.offeringId,
        isActive: true,
      },
    });

    if (!existingAssignment) {
      await prisma.teacherAssignment.create({
        data: {
          teacherId: teacher.id,
          courseOfferingId: t.offeringId,
          assignmentRole: TeacherAssignmentRole.PRIMARY,
          isActive: true,
          assignedById: seedAdmin.id,
        },
      });
    }
  }

  // 7. Seed Fictional Students, Academic History & Enrollments
  const fictionalStudents = [
    {
      username: 'dev.student1.fictional',
      phone: '+251900000201',
      studentCode: 'STU-DEV-0001',
      firstNameEn: 'Sample',
      lastNameEn: 'StudentOne',
      firstNameAm: 'ናሙና',
      lastNameAm: 'ተማሪ አንድ',
      gender: Gender.MALE,
    },
    {
      username: 'dev.student2.fictional',
      phone: '+251900000202',
      studentCode: 'STU-DEV-0002',
      firstNameEn: 'Sample',
      lastNameEn: 'StudentTwo',
      firstNameAm: 'ናሙና',
      lastNameAm: 'ተማሪ ሁለት',
      gender: Gender.FEMALE,
    },
    {
      username: 'dev.student3.fictional',
      phone: '+251900000203',
      studentCode: 'STU-DEV-0003',
      firstNameEn: 'Sample',
      lastNameEn: 'StudentThree',
      firstNameAm: 'ናሙና',
      lastNameAm: 'ተማሪ ሶስት',
      gender: Gender.MALE,
    },
  ];

  for (const s of fictionalStudents) {
    const user = await prisma.user.upsert({
      where: { username: s.username },
      update: {},
      create: {
        roleId: studentRoleId,
        username: s.username,
        phone: s.phone,
        passwordHash: null,
        status: UserStatus.PENDING_ACTIVATION,
        preferredLocale: Locale.am,
      },
    });

    const student = await prisma.student.upsert({
      where: { studentCode: s.studentCode },
      update: {},
      create: {
        userId: user.id,
        studentCode: s.studentCode,
        firstNameEn: s.firstNameEn,
        lastNameEn: s.lastNameEn,
        firstNameAm: s.firstNameAm,
        lastNameAm: s.lastNameAm,
        gender: s.gender,
        phone: s.phone,
        admissionDate: new Date('2026-09-14T00:00:00Z'),
        enrollmentStatus: StudentEnrollmentStatus.ACTIVE,
        currentProgramId: programRegular.id,
        currentAcademicLevelId: level1.id,
        currentClassGroupId: classGroupA.id,
      },
    });

    const existingHistory = await prisma.studentAcademicHistory.findFirst({
      where: {
        studentId: student.id,
        academicYearId: academicYear.id,
        academicLevelId: level1.id,
      },
    });

    if (!existingHistory) {
      await prisma.studentAcademicHistory.create({
        data: {
          studentId: student.id,
          academicYearId: academicYear.id,
          semesterId: semester1.id,
          programId: programRegular.id,
          academicLevelId: level1.id,
          classGroupId: classGroupA.id,
          actionType: AcademicHistoryAction.ADMITTED,
          status: AcademicHistoryStatus.IN_PROGRESS,
          promotedById: seedAdmin.id,
          effectiveDate: new Date('2026-09-14T00:00:00Z'),
          remarks: 'Initial fictional development placement',
        },
      });
    }

    for (const offering of [offeringDoctrine, offeringGeez]) {
      await prisma.enrollment.upsert({
        where: {
          studentId_courseOfferingId: {
            studentId: student.id,
            courseOfferingId: offering.id,
          },
        },
        update: {},
        create: {
          studentId: student.id,
          courseOfferingId: offering.id,
          status: EnrollmentStatus.ENROLLED,
          enrolledById: seedAdmin.id,
        },
      });
    }
  }

  // 8. Seed Configurable Default Assessment Categories
  const categorySeeds = [
    {
      code: 'QUIZ',
      nameEn: 'Quiz',
      nameAm: 'አጭር ፈተና',
      description: 'Short class quiz or oral check',
    },
    {
      code: 'ASSIGNMENT',
      nameEn: 'Assignment',
      nameAm: 'የቤት ሥራ',
      description: 'Homework, reading reflection, or project work',
    },
    {
      code: 'MIDTERM',
      nameEn: 'Midterm Exam',
      nameAm: 'የመካከለኛ ወቅት ፈተና',
      description: 'Mid-semester examination',
    },
    {
      code: 'FINAL_EXAM',
      nameEn: 'Final Exam',
      nameAm: 'የመጨረሻ ፈተና',
      description: 'End-of-semester final examination',
    },
    {
      code: 'PARTICIPATION',
      nameEn: 'Class Participation',
      nameAm: 'የክፍል ተሳትፎ',
      description: 'Ongoing class engagement and discussion',
    },
  ];

  for (const cat of categorySeeds) {
    await prisma.assessmentCategory.upsert({
      where: { code: cat.code },
      update: {},
      create: cat,
    });
  }
}

main()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
