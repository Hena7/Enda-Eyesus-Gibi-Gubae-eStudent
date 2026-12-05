import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { AcademicYearStatus, SemesterStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

function toBoolean(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
}

export class AcademicListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => toBoolean(value))
  @IsBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicLevelId?: string;
}

export class CreateDepartmentDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nameEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nameAm!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateDepartmentDto extends PartialType(CreateDepartmentDto) {}

export class CreateProgramDto {
  @ApiProperty()
  @IsUUID()
  departmentId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nameEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nameAm!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  durationYears?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateProgramDto extends PartialType(CreateProgramDto) {}

export class CreateAcademicYearDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAm!: string;

  @ApiProperty()
  @IsDateString()
  startDate!: string;

  @ApiProperty()
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({ enum: AcademicYearStatus, default: AcademicYearStatus.PLANNED })
  @IsOptional()
  @IsEnum(AcademicYearStatus)
  status?: AcademicYearStatus;
}

export class UpdateAcademicYearDto extends PartialType(CreateAcademicYearDto) {}

export class CreateSemesterDto {
  @ApiProperty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAm!: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  sequenceOrder!: number;

  @ApiProperty()
  @IsDateString()
  startDate!: string;

  @ApiProperty()
  @IsDateString()
  endDate!: string;

  @ApiPropertyOptional({ enum: SemesterStatus, default: SemesterStatus.PLANNED })
  @IsOptional()
  @IsEnum(SemesterStatus)
  status?: SemesterStatus;
}

export class UpdateSemesterDto extends PartialType(CreateSemesterDto) {}

export class CreateAcademicLevelDto {
  @ApiProperty()
  @IsUUID()
  programId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nameAm!: string;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  sequenceOrder!: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateAcademicLevelDto extends PartialType(CreateAcademicLevelDto) {}

export class CreateClassGroupDto {
  @ApiProperty()
  @IsUUID()
  academicYearId!: string;

  @ApiProperty()
  @IsUUID()
  programId!: string;

  @ApiProperty()
  @IsUUID()
  academicLevelId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nameEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nameAm!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  capacity?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateClassGroupDto extends PartialType(CreateClassGroupDto) {}

export class CreateCourseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(30)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  titleEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  titleAm!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumberString()
  creditHours?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionAm?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCourseDto extends PartialType(CreateCourseDto) {}
