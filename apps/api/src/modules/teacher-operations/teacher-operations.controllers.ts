import type {
  AssessmentCategoryDto,
  AssessmentDto,
  AssessmentMarksResponse,
  AttendanceSessionDto,
  AttendanceSessionRecordsResponse,
  BulkAttendanceSaveResultDto,
  BulkMarksSaveResultDto,
  OfferingStudentSummaryDto,
  PaginatedResponse,
  TeacherCourseReportDto,
} from '@estudent/contracts';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import {
  AssessmentCategoryListQueryDto,
  BulkSaveMarksDto,
  BulkUpsertAttendanceRecordsDto,
  CreateAssessmentCategoryDto,
  CreateAssessmentDto,
  CreateAttendanceSessionDto,
  UpdateAssessmentCategoryDto,
  UpdateAssessmentDto,
  UpdateAttendanceSessionDto,
} from './teacher-operations.dto';
import { TeacherOperationsService } from './teacher-operations.service';

@ApiTags('Teacher Operations — Assessment Categories')
@ApiBearerAuth()
@Controller('assessment-categories')
export class AssessmentCategoriesController {
  constructor(private readonly opsService: TeacherOperationsService) {}

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Get()
  @ApiOperation({ summary: 'List configurable assessment categories' })
  list(
    @Query() query: AssessmentCategoryListQueryDto,
  ): Promise<PaginatedResponse<AssessmentCategoryDto>> {
    return this.opsService.listCategories(query);
  }

  @Roles('SUPER_ADMIN')
  @Post()
  @ApiOperation({ summary: 'Create configurable assessment category (Super Admin only)' })
  create(
    @Body() dto: CreateAssessmentCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssessmentCategoryDto> {
    return this.opsService.createCategory(dto, actor);
  }

  @Roles('SUPER_ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Update assessment category (Super Admin only)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssessmentCategoryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssessmentCategoryDto> {
    return this.opsService.updateCategory(id, dto, actor);
  }

  @Roles('SUPER_ADMIN')
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive assessment category (Super Admin only)' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AssessmentCategoryDto> {
    return this.opsService.archiveCategory(id, actor);
  }
}

@ApiTags('Teacher Operations — Course Offering Scoped Attendance & Assessments')
@ApiBearerAuth()
@Roles('SUPER_ADMIN', 'TEACHER')
@Controller('course-offerings/:offeringId')
export class OfferingTeacherOpsController {
  constructor(private readonly opsService: TeacherOperationsService) {}

  @Get('roster')
  @ApiOperation({
    summary: 'List enrolled roster for a course offering (Super Admin or assigned Teacher)',
  })
  getRoster(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponse<OfferingStudentSummaryDto>> {
    return this.opsService.getOfferingRoster(actor, offeringId, query);
  }

  @Get('attendance-sessions')
  @ApiOperation({ summary: 'List attendance sessions for a scoped course offering' })
  listAttendanceSessions(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponse<AttendanceSessionDto>> {
    return this.opsService.listAttendanceSessions(actor, offeringId, query);
  }

  @Post('attendance-sessions')
  @ApiOperation({ summary: 'Create an attendance session for a scoped course offering' })
  createAttendanceSession(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
    @Body() dto: CreateAttendanceSessionDto,
  ): Promise<AttendanceSessionDto> {
    return this.opsService.createAttendanceSession(actor, offeringId, dto);
  }

  @Get('assessments')
  @ApiOperation({ summary: 'List assessments for a scoped course offering' })
  listAssessments(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponse<AssessmentDto>> {
    return this.opsService.listAssessments(actor, offeringId, query);
  }

  @Post('assessments')
  @ApiOperation({ summary: 'Create an assessment for a scoped course offering' })
  createAssessment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
    @Body() dto: CreateAssessmentDto,
  ): Promise<AssessmentDto> {
    return this.opsService.createAssessment(actor, offeringId, dto);
  }

  @Get('reports/teacher')
  @ApiOperation({
    summary: 'Get attendance and raw gradebook summary report for a scoped offering',
  })
  getCourseReport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
  ): Promise<TeacherCourseReportDto> {
    return this.opsService.getCourseReport(actor, offeringId);
  }
}

@ApiTags('Teacher Operations — Attendance Session Records')
@ApiBearerAuth()
@Roles('SUPER_ADMIN', 'TEACHER')
@Controller('attendance-sessions')
export class AttendanceSessionsController {
  constructor(private readonly opsService: TeacherOperationsService) {}

  @Patch(':sessionId')
  @ApiOperation({ summary: 'Update attendance session details or finalize/reopen status' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: UpdateAttendanceSessionDto,
  ): Promise<AttendanceSessionDto> {
    return this.opsService.updateAttendanceSession(actor, sessionId, dto);
  }

  @Get(':sessionId/records')
  @ApiOperation({
    summary: 'Get enrolled student roster paired with attendance records for session',
  })
  getRecords(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
  ): Promise<AttendanceSessionRecordsResponse> {
    return this.opsService.getSessionRecords(actor, sessionId);
  }

  @Put(':sessionId/records/bulk')
  @ApiOperation({ summary: 'Transactionally batch-save attendance records for a session' })
  bulkUpsert(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() dto: BulkUpsertAttendanceRecordsDto,
  ): Promise<BulkAttendanceSaveResultDto> {
    return this.opsService.bulkUpsertSessionRecords(actor, sessionId, dto);
  }
}

@ApiTags('Teacher Operations — Assessments & Marks')
@ApiBearerAuth()
@Roles('SUPER_ADMIN', 'TEACHER')
@Controller('assessments')
export class AssessmentsController {
  constructor(private readonly opsService: TeacherOperationsService) {}

  @Patch(':assessmentId')
  @ApiOperation({ summary: 'Update an assessment (blocked when locked for teachers)' })
  update(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @Body() dto: UpdateAssessmentDto,
  ): Promise<AssessmentDto> {
    return this.opsService.updateAssessment(actor, assessmentId, dto);
  }

  @Delete(':assessmentId')
  @ApiOperation({ summary: 'Delete an ungraded, unlocked assessment' })
  remove(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
  ): Promise<{ deleted: true }> {
    return this.opsService.deleteAssessment(actor, assessmentId);
  }

  @Get(':assessmentId/marks')
  @ApiOperation({
    summary: 'Get enrolled student roster with marks and optimistic concurrency versions',
  })
  getMarks(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
  ): Promise<AssessmentMarksResponse> {
    return this.opsService.getAssessmentMarks(actor, assessmentId);
  }

  @Put(':assessmentId/marks/bulk')
  @ApiOperation({ summary: 'Transactionally batch-save student assessment marks with validation' })
  bulkSaveMarks(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('assessmentId', ParseUUIDPipe) assessmentId: string,
    @Body() dto: BulkSaveMarksDto,
  ): Promise<BulkMarksSaveResultDto> {
    return this.opsService.bulkSaveMarks(actor, assessmentId, dto);
  }
}
