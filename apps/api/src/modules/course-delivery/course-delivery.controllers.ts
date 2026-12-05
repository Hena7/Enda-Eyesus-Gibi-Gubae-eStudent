import type {
  CourseOfferingDto,
  EnrollmentDto,
  PaginatedResponse,
  TeacherAssignmentDto,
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
  BulkEnrollmentDto,
  CourseOfferingListQueryDto,
  CreateCourseOfferingDto,
  CreateEnrollmentDto,
  CreateTeacherAssignmentDto,
  EnrollmentListQueryDto,
  TeacherAssignmentListQueryDto,
  UpdateCourseOfferingDto,
  UpdateEnrollmentStatusDto,
} from './course-delivery.dto';
import { CourseDeliveryService } from './course-delivery.service';

@ApiTags('Course Delivery — Course Offerings')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('course-offerings')
export class CourseOfferingsController {
  constructor(private readonly deliveryService: CourseDeliveryService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated course offerings' })
  list(@Query() query: CourseOfferingListQueryDto): Promise<PaginatedResponse<CourseOfferingDto>> {
    return this.deliveryService.listOfferings(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create course offering' })
  create(
    @Body() dto: CreateCourseOfferingDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CourseOfferingDto> {
    return this.deliveryService.createOffering(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update course offering' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCourseOfferingDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CourseOfferingDto> {
    return this.deliveryService.updateOffering(id, dto, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive course offering' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CourseOfferingDto> {
    return this.deliveryService.archiveOffering(id, actor);
  }
}

@ApiTags('Course Delivery — Teacher Assignments')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('teacher-assignments')
export class TeacherAssignmentsController {
  constructor(private readonly deliveryService: CourseDeliveryService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated teacher assignments' })
  list(
    @Query() query: TeacherAssignmentListQueryDto,
  ): Promise<PaginatedResponse<TeacherAssignmentDto>> {
    return this.deliveryService.listTeacherAssignments(query);
  }

  @Post()
  @ApiOperation({ summary: 'Assign teacher to a course offering' })
  assign(
    @Body() dto: CreateTeacherAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TeacherAssignmentDto> {
    return this.deliveryService.assignTeacher(dto, actor);
  }

  @Post(':id/unassign')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Unassign teacher from a course offering' })
  unassign(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TeacherAssignmentDto> {
    return this.deliveryService.unassignTeacher(id, actor);
  }
}

@ApiTags('Course Delivery — Enrollments')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('enrollments')
export class EnrollmentsController {
  constructor(private readonly deliveryService: CourseDeliveryService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated student enrollments' })
  list(@Query() query: EnrollmentListQueryDto): Promise<PaginatedResponse<EnrollmentDto>> {
    return this.deliveryService.listEnrollments(query);
  }

  @Post()
  @ApiOperation({ summary: 'Enroll a student in a course offering' })
  enroll(
    @Body() dto: CreateEnrollmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<EnrollmentDto> {
    return this.deliveryService.createEnrollment(dto, actor);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk enroll students or an entire class group into an offering' })
  bulkEnroll(
    @Body() dto: BulkEnrollmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<{ enrolledCount: number; skippedDuplicates: number }> {
    return this.deliveryService.bulkEnroll(dto, actor);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update enrollment status (ENROLLED, DROPPED, WITHDRAWN, COMPLETED)' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEnrollmentStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<EnrollmentDto> {
    return this.deliveryService.updateEnrollmentStatus(id, dto, actor);
  }
}
