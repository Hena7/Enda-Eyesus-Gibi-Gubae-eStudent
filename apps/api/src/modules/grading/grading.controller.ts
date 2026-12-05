import type {
  GradingPolicyDto,
  GradingPolicyVersionDto,
  PaginatedResponse,
  PolicySimulationResponseDto,
} from '@estudent/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import {
  CreateGradingPolicyDto,
  GradingPolicyListQueryDto,
  SimulatePolicyVersionDto,
  UpdatePolicyVersionDto,
} from './grading.dto';
import { GradingService } from './grading.service';

@ApiTags('Grading Policies & Configurable Engine')
@ApiBearerAuth()
@Controller('grading-policies')
export class GradingController {
  constructor(private readonly gradingService: GradingService) {}

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Get()
  @ApiOperation({ summary: 'List grading policies and versions' })
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: GradingPolicyListQueryDto,
  ): Promise<PaginatedResponse<GradingPolicyDto>> {
    return this.gradingService.listPolicies(actor, query);
  }

  @Roles('SUPER_ADMIN')
  @Post()
  @ApiOperation({ summary: 'Create a configurable grading policy with initial DRAFT v1' })
  create(
    @Body() dto: CreateGradingPolicyDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<GradingPolicyDto> {
    return this.gradingService.createPolicy(dto, actor);
  }

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Get('versions/:versionId')
  @ApiOperation({
    summary: 'Inspect grading policy version rules, weights, scales, and validation',
  })
  getVersion(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('versionId', ParseUUIDPipe) versionId: string,
  ): Promise<GradingPolicyVersionDto> {
    return this.gradingService.getPolicyVersion(actor, versionId);
  }

  @Roles('SUPER_ADMIN')
  @Patch('versions/:versionId')
  @ApiOperation({ summary: 'Update mutable DRAFT policy version rules (409 if immutable/active)' })
  updateDraft(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body() dto: UpdatePolicyVersionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<GradingPolicyVersionDto> {
    return this.gradingService.updateDraftVersion(versionId, dto, actor);
  }

  @Roles('SUPER_ADMIN')
  @Post('versions/:versionId/clone-draft')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Clone an existing version into a new mutable DRAFT version' })
  cloneDraft(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<GradingPolicyVersionDto> {
    return this.gradingService.cloneVersionToDraft(versionId, actor);
  }

  @Roles('SUPER_ADMIN')
  @Post('versions/:versionId/simulate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Dry-run simulate policy version without modifying database records' })
  simulate(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body() dto: SimulatePolicyVersionDto,
  ): Promise<PolicySimulationResponseDto> {
    return this.gradingService.simulatePolicyVersion(versionId, dto);
  }

  @Roles('SUPER_ADMIN')
  @Post('versions/:versionId/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Validate policy rules and atomically activate & freeze version as immutable',
  })
  activate(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<GradingPolicyVersionDto> {
    return this.gradingService.activatePolicyVersion(versionId, actor);
  }
}
