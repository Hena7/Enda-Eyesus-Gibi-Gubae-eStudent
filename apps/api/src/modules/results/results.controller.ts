import type {
  CourseResultDto,
  OfferingResultsOverviewDto,
  PaginatedResponse,
  ResultSubmissionDetailDto,
  ResultSubmissionSummaryDto,
} from '@estudent/contracts';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import {
  CreateResultRevisionDto,
  ListSubmissionsQueryDto,
  RejectSubmissionDto,
} from './results.dto';
import { ResultsService } from './results.service';

@ApiTags('Results Workflow & Publication')
@ApiBearerAuth()
@Controller()
export class ResultsController {
  constructor(private readonly resultsService: ResultsService) {}

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Get('course-offerings/:offeringId/results')
  @ApiOperation({
    summary: 'Get draft/submitted/published course results and submissions overview',
  })
  getOfferingResults(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
  ): Promise<OfferingResultsOverviewDto> {
    return this.resultsService.getOfferingOverview(actor, offeringId);
  }

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Post('course-offerings/:offeringId/results/calculate-preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Calculate and persist DRAFT course result previews (hidden from students)',
  })
  calculatePreview(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
  ): Promise<OfferingResultsOverviewDto> {
    return this.resultsService.calculatePreview(actor, offeringId);
  }

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Post('course-offerings/:offeringId/results/submit')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Freeze assessments and submit canonical ResultSubmission snapshot for Super Admin review',
  })
  submitOfferingResults(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
  ): Promise<ResultSubmissionDetailDto> {
    return this.resultsService.submitOfferingResults(actor, offeringId);
  }

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Get('result-submissions')
  @ApiOperation({
    summary: 'List result submissions queue (Super Admin all; Teacher assigned only)',
  })
  listSubmissions(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ListSubmissionsQueryDto,
  ): Promise<PaginatedResponse<ResultSubmissionSummaryDto>> {
    return this.resultsService.listSubmissions(actor, query);
  }

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Get('result-submissions/:submissionId')
  @ApiOperation({ summary: 'Inspect frozen ResultSubmission snapshot items and mark breakdowns' })
  getSubmissionDetail(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
  ): Promise<ResultSubmissionDetailDto> {
    return this.resultsService.getSubmissionDetail(actor, submissionId);
  }

  @Roles('SUPER_ADMIN')
  @Post('result-submissions/:submissionId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve SUBMITTED result submission (Super Admin only)' })
  approveSubmission(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
  ): Promise<ResultSubmissionDetailDto> {
    return this.resultsService.approveSubmission(actor, submissionId);
  }

  @Roles('SUPER_ADMIN')
  @Post('result-submissions/:submissionId/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reject SUBMITTED result submission with reason and unlock offering back to DRAFT',
  })
  rejectSubmission(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
    @Body() dto: RejectSubmissionDto,
  ): Promise<ResultSubmissionDetailDto> {
    return this.resultsService.rejectSubmission(actor, submissionId, dto);
  }

  @Roles('SUPER_ADMIN')
  @Post('result-submissions/:submissionId/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Atomically publish APPROVED submission, publish CourseResults, log ResultRevision v1, and notify students',
  })
  publishSubmission(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('submissionId', ParseUUIDPipe) submissionId: string,
  ): Promise<ResultSubmissionDetailDto> {
    return this.resultsService.publishSubmission(actor, submissionId);
  }

  @Roles('SUPER_ADMIN')
  @Post('results/:courseResultId/revisions')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create audited post-publication ResultRevision under pinned grading policy version',
  })
  createRevision(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('courseResultId', ParseUUIDPipe) courseResultId: string,
    @Body() dto: CreateResultRevisionDto,
  ): Promise<CourseResultDto> {
    return this.resultsService.createRevision(actor, courseResultId, dto);
  }
}
