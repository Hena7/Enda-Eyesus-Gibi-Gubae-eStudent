import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Locale, RoleCode, UserStatus } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

export class ListUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: RoleCode })
  @IsOptional()
  @IsEnum(RoleCode)
  roleCode?: RoleCode;

  @ApiPropertyOptional({ enum: UserStatus })
  @IsOptional()
  @IsEnum(UserStatus)
  status?: UserStatus;
}

export class CreateUserDto {
  @ApiProperty({ enum: RoleCode })
  @IsEnum(RoleCode)
  roleCode!: RoleCode;

  @ApiPropertyOptional()
  @ValidateIf((o: CreateUserDto) => !o.email && !o.phone)
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  username?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(9)
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional({ enum: Locale, default: Locale.am })
  @IsOptional()
  @IsEnum(Locale)
  preferredLocale?: Locale = Locale.am;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: [UserStatus.ACTIVE, UserStatus.INACTIVE, UserStatus.SUSPENDED] })
  @IsEnum(UserStatus)
  status!: UserStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
