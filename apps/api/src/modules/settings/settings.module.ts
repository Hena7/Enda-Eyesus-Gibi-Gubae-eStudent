import { Body, Controller, Get, Injectable, Module, Param, Put } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Prisma, SystemSettingCategory } from '@prisma/client';
import { IsEnum, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

class UpsertSystemSettingDto {
  @ApiProperty({ type: Object })
  @IsObject()
  valueJson!: Record<string, unknown>;

  @ApiProperty({ enum: SystemSettingCategory })
  @IsEnum(SystemSettingCategory)
  category!: SystemSettingCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async list() {
    return this.prisma.systemSetting.findMany({
      orderBy: [{ category: 'asc' }, { key: 'asc' }],
    });
  }

  async upsert(key: string, dto: UpsertSystemSettingDto, actor: AuthenticatedUser) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.systemSetting.findUnique({ where: { key } });
      const updated = await tx.systemSetting.upsert({
        where: { key },
        update: {
          valueJson: dto.valueJson as Prisma.InputJsonValue,
          category: dto.category,
          description: dto.description,
          updatedById: actor.id,
        },
        create: {
          key,
          valueJson: dto.valueJson as Prisma.InputJsonValue,
          category: dto.category,
          description: dto.description,
          updatedById: actor.id,
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'SYSTEM_SETTING_UPSERTED',
          entityType: 'SystemSetting',
          entityId: key,
          beforeJson: existing?.valueJson ?? null,
          afterJson: dto.valueJson,
        },
        tx,
      );

      return updated;
    });
  }
}

@ApiTags('Settings')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'List institutional system settings (Super Admin only)' })
  list() {
    return this.settingsService.list();
  }

  @Put(':key')
  @ApiOperation({ summary: 'Upsert institutional system setting (Super Admin only)' })
  upsert(
    @Param('key') key: string,
    @Body() dto: UpsertSystemSettingDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.settingsService.upsert(key, dto, actor);
  }
}

@Module({
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
