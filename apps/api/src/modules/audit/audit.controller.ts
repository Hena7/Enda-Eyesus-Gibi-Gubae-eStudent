import type { AuditLogEntryDto, PaginatedResponse } from '@estudent/contracts';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { AuditService } from './audit.service';

class AuditLogsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  action?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  entityType?: string;
}

@ApiTags('Audit Logs')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated audit log entries (Super Admin only)' })
  list(@Query() query: AuditLogsQueryDto): Promise<PaginatedResponse<AuditLogEntryDto>> {
    return this.auditService.listLogs(query);
  }
}
