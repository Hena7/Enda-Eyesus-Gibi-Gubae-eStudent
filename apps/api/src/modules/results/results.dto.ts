import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MarkStatus, SubmissionStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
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

export class ListSubmissionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SubmissionStatus })
  @IsOptional()
  @IsEnum(SubmissionStatus)
  status?: SubmissionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseOfferingId?: string;
}

export class RejectSubmissionDto {
  @ApiProperty({ example: 'Final exam score for row 3 needs verification.' })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  rejectionReason!: string;
}

export class RevisionMarkCorrectionDto {
  @ApiProperty()
  @IsUUID()
  assessmentId!: string;

  @ApiProperty({ enum: MarkStatus })
  @IsEnum(MarkStatus)
  status!: MarkStatus;

  @ApiPropertyOptional({ nullable: true })
  @Transform(({ value }: { value: unknown }) =>
    value === null || value === undefined || value === '' ? null : Number(value),
  )
  @ValidateIf((o: RevisionMarkCorrectionDto) => o.rawScore !== null && o.rawScore !== undefined)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(10000)
  rawScore?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  remarks?: string;
}

export class CreateResultRevisionDto {
  @ApiProperty({ example: 'Approved appeal: Final exam Q4 grading correction.' })
  @IsString()
  @MinLength(5)
  @MaxLength(1000)
  reason!: string;

  @ApiPropertyOptional({ type: [RevisionMarkCorrectionDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => RevisionMarkCorrectionDto)
  markCorrections?: RevisionMarkCorrectionDto[];
}
