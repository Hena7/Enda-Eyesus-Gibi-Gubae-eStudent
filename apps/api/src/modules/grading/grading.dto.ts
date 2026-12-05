import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GradingScopeType, MarkStatus, MissingMarkRule, RoundingMode } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class GradingPolicyListQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: GradingScopeType })
  @IsOptional()
  @IsEnum(GradingScopeType)
  scopeType?: GradingScopeType;
}

export class AssessmentWeightInputDto {
  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiProperty({ example: 25 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  weightPercentage!: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  minAssessmentsCount?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(20)
  dropLowestCount?: number;
}

export class GradeScaleInputDto {
  @ApiProperty({ example: 'A' })
  @IsString()
  @MinLength(1)
  @MaxLength(16)
  letterGrade!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  labelEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  labelAm?: string;

  @ApiProperty({ example: 90 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  minPercentage!: number;

  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  maxPercentage!: number;

  @ApiPropertyOptional({ nullable: true })
  @Transform(({ value }: { value: unknown }) =>
    value === null || value === undefined || value === '' ? null : Number(value),
  )
  @ValidateIf((o: GradeScaleInputDto) => o.gradePoints !== null && o.gradePoints !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10)
  gradePoints?: number | null;

  @ApiProperty()
  @IsBoolean()
  isPassing!: boolean;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  sequenceOrder!: number;
}

export class CreateGradingPolicyDto {
  @ApiProperty({ example: 'INST-DEFAULT' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty({ example: 'Standard Regular Curriculum Policy' })
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  nameEn!: string;

  @ApiProperty({ example: 'መደበኛ የውጤት አሰጣጥ ፖሊሲ' })
  @IsString()
  @MinLength(1)
  @MaxLength(150)
  nameAm!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ enum: GradingScopeType, default: GradingScopeType.INSTITUTION })
  @IsOptional()
  @IsEnum(GradingScopeType)
  scopeType?: GradingScopeType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  passThresholdPercentage?: number;
}

export class UpdatePolicyVersionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireWeightsSumTo100?: boolean;

  @ApiPropertyOptional({ enum: RoundingMode })
  @IsOptional()
  @IsEnum(RoundingMode)
  roundingMode?: RoundingMode;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2)
  roundingPrecision?: number;

  @ApiPropertyOptional({ enum: MissingMarkRule })
  @IsOptional()
  @IsEnum(MissingMarkRule)
  missingMarkRule?: MissingMarkRule;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  passThresholdPercentage?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  attendanceEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  attendanceWeightPercentage?: number;

  @ApiPropertyOptional({ nullable: true })
  @Transform(({ value }: { value: unknown }) =>
    value === null || value === undefined || value === '' ? null : Number(value),
  )
  @ValidateIf(
    (o: UpdatePolicyVersionDto) =>
      o.attendanceMinRequiredPercentage !== null && o.attendanceMinRequiredPercentage !== undefined,
  )
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  attendanceMinRequiredPercentage?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  attendanceExcusedAsPresent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1)
  attendanceLateWeight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  gpaScaleEnabled?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @Transform(({ value }: { value: unknown }) =>
    value === null || value === undefined || value === '' ? null : Number(value),
  )
  @ValidateIf((o: UpdatePolicyVersionDto) => o.gpaScaleMax !== null && o.gpaScaleMax !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10)
  gpaScaleMax?: number | null;

  @ApiPropertyOptional({ type: [AssessmentWeightInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => AssessmentWeightInputDto)
  assessmentWeights?: AssessmentWeightInputDto[];

  @ApiPropertyOptional({ type: [GradeScaleInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => GradeScaleInputDto)
  gradeScales?: GradeScaleInputDto[];
}

export class SyntheticScoreInputDto {
  @ApiProperty()
  @IsUUID()
  categoryId!: string;

  @ApiPropertyOptional({ example: 15, nullable: true })
  @Transform(({ value }: { value: unknown }) =>
    value === null || value === undefined || value === '' ? null : Number(value),
  )
  @ValidateIf((o: SyntheticScoreInputDto) => o.rawScore !== null && o.rawScore !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  rawScore?: number | null;

  @ApiProperty({ example: 20 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(10000)
  maxScore!: number;

  @ApiPropertyOptional({ enum: MarkStatus, default: MarkStatus.GRADED })
  @IsOptional()
  @IsEnum(MarkStatus)
  status?: MarkStatus;
}

export class SyntheticAttendanceInputDto {
  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  presentCount!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  absentCount!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  lateCount!: number;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  excusedCount!: number;
}

export class SyntheticStudentSimulationDto {
  @ApiProperty({ example: 'Sample Student 1' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  studentLabel!: string;

  @ApiProperty({ type: [SyntheticScoreInputDto] })
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SyntheticScoreInputDto)
  scores!: SyntheticScoreInputDto[];

  @ApiPropertyOptional({ type: SyntheticAttendanceInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => SyntheticAttendanceInputDto)
  attendance?: SyntheticAttendanceInputDto;
}

export class SimulatePolicyVersionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseOfferingId?: string;

  @ApiPropertyOptional({ type: [SyntheticStudentSimulationDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SyntheticStudentSimulationDto)
  syntheticStudents?: SyntheticStudentSimulationDto[];
}
