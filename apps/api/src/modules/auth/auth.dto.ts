import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Locale } from '@prisma/client';
import { IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const PASSWORD_COMPLEXITY_REGEX = /^(?=.*[A-Za-z])(?=.*\d).+$/;
const PASSWORD_COMPLEXITY_MESSAGE = 'Password must contain at least one letter and one number.';

export class LoginDto {
  @ApiProperty({ description: 'Username, email, or normalized phone number' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  identifier!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

export class RefreshTokenDto {
  @ApiPropertyOptional({
    description: 'Optional refresh token fallback when HttpOnly cookie is unavailable',
  })
  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(512)
  refreshToken?: string;
}

export class ActivateAccountDto {
  @ApiProperty({ description: 'Username, email, or phone number' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  identifier!: string;

  @ApiProperty({ description: 'One-time activation code issued by Super Admin' })
  @IsString()
  @MinLength(6)
  @MaxLength(32)
  activationCode!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(PASSWORD_COMPLEXITY_REGEX, { message: PASSWORD_COMPLEXITY_MESSAGE })
  newPassword!: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(PASSWORD_COMPLEXITY_REGEX, { message: PASSWORD_COMPLEXITY_MESSAGE })
  newPassword!: string;
}

export class CompletePasswordResetDto {
  @ApiProperty({ description: 'Username, email, or phone number' })
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  identifier!: string;

  @ApiProperty({ description: 'Admin-issued one-time reset token' })
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  resetToken!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(PASSWORD_COMPLEXITY_REGEX, { message: PASSWORD_COMPLEXITY_MESSAGE })
  newPassword!: string;
}

export class UpdatePreferencesDto {
  @ApiProperty({ enum: Locale })
  @IsEnum(Locale)
  preferredLocale!: Locale;
}
