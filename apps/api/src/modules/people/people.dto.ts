import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  AcademicHistoryAction,
  AcademicHistoryStatus,
  Gender,
  Locale,
  StudentEnrollmentStatus,
  TeacherEmploymentStatus,
} from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

function toBoolean(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
}

export class ListStudentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toBoolean(value))
  @IsBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicLevelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @ApiPropertyOptional({ enum: StudentEnrollmentStatus })
  @IsOptional()
  @IsEnum(StudentEnrollmentStatus)
  enrollmentStatus?: StudentEnrollmentStatus;
}

export class CreateStudentDto {
  @ApiPropertyOptional({ description: 'Leave empty to auto-generate transactionally' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  studentCode?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstNameEn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleNameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastNameEn?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstNameAm!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleNameAm?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastNameAm?: string;

  @ApiProperty({ enum: Gender })
  @IsEnum(Gender)
  gender!: Gender;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiPropertyOptional()
  @ValidateIf((o: CreateStudentDto) => !o.email)
  @IsString()
  @MinLength(9)
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  emergencyContactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  emergencyContactPhone?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  serviceDepartment?: string;

  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  universityDepartment?: string;

  @ApiPropertyOptional({ maxLength: 60 })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  studyYear?: string;

  @ApiPropertyOptional({ maxLength: 40 })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  dormBlock?: string;

  @ApiPropertyOptional({ maxLength: 40 })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  dormRoom?: string;

  @ApiProperty()
  @IsDateString()
  admissionDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicLevelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @ApiPropertyOptional({ description: 'Optional academic year for initial StudentAcademicHistory' })
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ enum: Locale, default: Locale.am })
  @IsOptional()
  @IsEnum(Locale)
  preferredLocale?: Locale;
}

export class UpdateStudentDto extends PartialType(CreateStudentDto) {
  @ApiPropertyOptional({ enum: StudentEnrollmentStatus })
  @IsOptional()
  @IsEnum(StudentEnrollmentStatus)
  enrollmentStatus?: StudentEnrollmentStatus;
}

export class PromoteStudentDto {
  @ApiProperty()
  @IsUUID()
  academicYearId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiProperty()
  @IsUUID()
  programId!: string;

  @ApiProperty()
  @IsUUID()
  academicLevelId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @ApiPropertyOptional({ enum: AcademicHistoryAction, default: AcademicHistoryAction.PROMOTED })
  @IsOptional()
  @IsEnum(AcademicHistoryAction)
  actionType?: AcademicHistoryAction;

  @ApiPropertyOptional({ enum: AcademicHistoryStatus, default: AcademicHistoryStatus.IN_PROGRESS })
  @IsOptional()
  @IsEnum(AcademicHistoryStatus)
  status?: AcademicHistoryStatus;

  @ApiPropertyOptional({ enum: StudentEnrollmentStatus })
  @IsOptional()
  @IsEnum(StudentEnrollmentStatus)
  enrollmentStatus?: StudentEnrollmentStatus;

  @ApiProperty()
  @IsDateString()
  effectiveDate!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class ListTeachersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toBoolean(value))
  @IsBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({ enum: TeacherEmploymentStatus })
  @IsOptional()
  @IsEnum(TeacherEmploymentStatus)
  employmentStatus?: TeacherEmploymentStatus;
}

export class CreateTeacherDto {
  @ApiPropertyOptional({ description: 'Leave empty to auto-generate transactionally' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  teacherCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  titleEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  titleAm?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstNameEn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleNameEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastNameEn?: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstNameAm!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  middleNameAm?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastNameAm?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(150)
  specialization?: string;

  @ApiPropertyOptional()
  @ValidateIf((o: CreateTeacherDto) => !o.email)
  @IsString()
  @MinLength(9)
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  hireDate?: string;

  @ApiPropertyOptional({ enum: Locale, default: Locale.am })
  @IsOptional()
  @IsEnum(Locale)
  preferredLocale?: Locale;
}

export class UpdateTeacherDto extends PartialType(CreateTeacherDto) {
  @ApiPropertyOptional({ enum: TeacherEmploymentStatus })
  @IsOptional()
  @IsEnum(TeacherEmploymentStatus)
  employmentStatus?: TeacherEmploymentStatus;
}
