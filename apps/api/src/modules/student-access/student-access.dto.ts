import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class StudentOfferingFilterQueryDto {
  @ApiPropertyOptional({ description: 'Filter by course offering UUID' })
  @IsOptional()
  @IsUUID()
  courseOfferingId?: string;
}

export class NotificationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Return only unread notifications' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === 'true' || value === true)
  @IsBoolean()
  unreadOnly?: boolean;
}

export class UpdateMyStudentProfileDto {
  @ApiPropertyOptional({
    description: 'Gibi Gubae service division (የአገልግሎት ክፍል)',
    maxLength: 120,
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  serviceDepartment?: string | null;

  @ApiPropertyOptional({
    description: 'University academic department (የትምህርት ክፍል / ዲፓርትመንት)',
    maxLength: 150,
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  universityDepartment?: string | null;

  @ApiPropertyOptional({
    description: 'Current university year of study (የትምህርት ዓመት)',
    maxLength: 60,
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  studyYear?: string | null;

  @ApiPropertyOptional({
    description: 'Campus dormitory block (ዶርም ብሎክ)',
    maxLength: 40,
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  dormBlock?: string | null;

  @ApiPropertyOptional({
    description: 'Campus dormitory room number (የክፍል ቁጥር)',
    maxLength: 40,
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  dormRoom?: string | null;

  @ApiPropertyOptional({ maxLength: 150 })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  emergencyContactName?: string | null;

  @ApiPropertyOptional({ maxLength: 32 })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  emergencyContactPhone?: string | null;
}
