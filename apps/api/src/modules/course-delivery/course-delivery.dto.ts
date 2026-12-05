import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CourseOfferingStatus, EnrollmentStatus, TeacherAssignmentRole } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

function toBoolean(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
}

export class CourseOfferingListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classGroupId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ enum: CourseOfferingStatus })
  @IsOptional()
  @IsEnum(CourseOfferingStatus)
  status?: CourseOfferingStatus;
}

export class CreateCourseOfferingDto {
  @ApiProperty()
  @IsUUID()
  courseId!: string;

  @ApiProperty()
  @IsUUID()
  semesterId!: string;

  @ApiProperty()
  @IsUUID()
  classGroupId!: string;

  @ApiPropertyOptional({ default: 'A' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  sectionCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  maxCapacity?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  gradingPolicyVersionId?: string | null;

  @ApiPropertyOptional({ enum: CourseOfferingStatus, default: CourseOfferingStatus.ACTIVE })
  @IsOptional()
  @IsEnum(CourseOfferingStatus)
  status?: CourseOfferingStatus;
}

export class UpdateCourseOfferingDto extends PartialType(CreateCourseOfferingDto) {}

export class TeacherAssignmentListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseOfferingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  teacherId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toBoolean(value))
  @IsBoolean()
  isActive?: boolean;
}

export class CreateTeacherAssignmentDto {
  @ApiProperty()
  @IsUUID()
  teacherId!: string;

  @ApiProperty()
  @IsUUID()
  courseOfferingId!: string;

  @ApiPropertyOptional({ enum: TeacherAssignmentRole, default: TeacherAssignmentRole.PRIMARY })
  @IsOptional()
  @IsEnum(TeacherAssignmentRole)
  assignmentRole?: TeacherAssignmentRole;
}

export class EnrollmentListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseOfferingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  studentId?: string;

  @ApiPropertyOptional({ enum: EnrollmentStatus })
  @IsOptional()
  @IsEnum(EnrollmentStatus)
  status?: EnrollmentStatus;
}

export class CreateEnrollmentDto {
  @ApiProperty()
  @IsUUID()
  studentId!: string;

  @ApiProperty()
  @IsUUID()
  courseOfferingId!: string;
}

export class BulkEnrollmentDto {
  @ApiProperty()
  @IsUUID()
  courseOfferingId!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true })
  studentIds?: string[];

  @ApiPropertyOptional({
    description: 'Enroll all active non-archived students in this class group',
  })
  @IsOptional()
  @IsUUID()
  classGroupId?: string;
}

export class UpdateEnrollmentStatusDto {
  @ApiProperty({ enum: EnrollmentStatus })
  @IsEnum(EnrollmentStatus)
  status!: EnrollmentStatus;
}
