import type {
  BulkImportResultDto,
  CreateStudentWithActivationResponse,
  CreateTeacherWithActivationResponse,
  PaginatedResponse,
  StudentAcademicHistoryDto,
  StudentDetailDto,
  TeacherDetailDto,
} from '@estudent/contracts';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { MAX_IMPORT_FILE_BYTES, STUDENT_IMPORT_TEMPLATE_HEADERS } from './bulk-import.util';
import {
  CreateStudentDto,
  CreateTeacherDto,
  ListStudentsQueryDto,
  ListTeachersQueryDto,
  PromoteStudentDto,
  UpdateStudentDto,
  UpdateTeacherDto,
} from './people.dto';
import { PeopleService } from './people.service';

@ApiTags('People — Students')
@ApiBearerAuth()
@Controller('students')
export class StudentsController {
  constructor(private readonly peopleService: PeopleService) {}

  @Roles('SUPER_ADMIN')
  @Get()
  @ApiOperation({ summary: 'List paginated students with filters (Super Admin only)' })
  list(@Query() query: ListStudentsQueryDto): Promise<PaginatedResponse<StudentDetailDto>> {
    return this.peopleService.listStudents(query);
  }

  @Roles('SUPER_ADMIN')
  @Get('import/template')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="estudent-import-template.csv"')
  @ApiOperation({ summary: 'Download CSV template for bulk student import' })
  getImportTemplate(): string {
    return `${STUDENT_IMPORT_TEMPLATE_HEADERS.join(',')}\n`;
  }

  @Roles('SUPER_ADMIN')
  @Post('import')
  @HttpCode(HttpStatus.OK)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMPORT_FILE_BYTES },
    }),
  )
  @ApiOperation({ summary: 'Bulk import students from CSV or Excel (.xlsx)' })
  bulkImport(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query('dryRun') dryRunRaw: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<BulkImportResultDto> {
    const dryRun = dryRunRaw === 'true';
    return this.peopleService.importStudents(file, dryRun, actor);
  }

  @Roles('SUPER_ADMIN')
  @Post()
  @ApiOperation({ summary: 'Register student and generate Student ID + activation code' })
  create(
    @Body() dto: CreateStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CreateStudentWithActivationResponse> {
    return this.peopleService.createStudent(dto, actor);
  }

  @Roles('SUPER_ADMIN', 'STUDENT')
  @Get(':id')
  @ApiOperation({ summary: 'Get student details (Super Admin or owning Student)' })
  getOne(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StudentDetailDto> {
    return this.peopleService.getStudentById(actor, id);
  }

  @Roles('SUPER_ADMIN')
  @Patch(':id')
  @ApiOperation({ summary: 'Update mutable student profile fields' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StudentDetailDto> {
    return this.peopleService.updateStudent(id, dto, actor);
  }

  @Roles('SUPER_ADMIN')
  @Post(':id/promote')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Promote or transfer student and append StudentAcademicHistory' })
  promote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PromoteStudentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StudentAcademicHistoryDto> {
    return this.peopleService.promoteStudent(id, dto, actor);
  }

  @Roles('SUPER_ADMIN', 'STUDENT')
  @Get(':id/history')
  @ApiOperation({ summary: 'Get chronological academic placement history for a student' })
  getHistory(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StudentAcademicHistoryDto[]> {
    return this.peopleService.getStudentHistory(actor, id);
  }

  @Roles('SUPER_ADMIN')
  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive student and deactivate linked user account' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<StudentDetailDto> {
    return this.peopleService.archiveStudent(id, actor);
  }
}

@ApiTags('People — Teachers')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('teachers')
export class TeachersController {
  constructor(private readonly peopleService: PeopleService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated teachers with filters' })
  list(@Query() query: ListTeachersQueryDto): Promise<PaginatedResponse<TeacherDetailDto>> {
    return this.peopleService.listTeachers(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create teacher profile + user account + activation code' })
  create(
    @Body() dto: CreateTeacherDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CreateTeacherWithActivationResponse> {
    return this.peopleService.createTeacher(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update teacher profile' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeacherDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TeacherDetailDto> {
    return this.peopleService.updateTeacher(id, dto, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive teacher and deactivate linked user account' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<TeacherDetailDto> {
    return this.peopleService.archiveTeacher(id, actor);
  }
}
