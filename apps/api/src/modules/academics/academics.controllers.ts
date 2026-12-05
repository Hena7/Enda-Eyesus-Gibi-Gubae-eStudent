import type {
  AcademicLevelDto,
  AcademicYearDto,
  ClassGroupDto,
  CourseDto,
  DepartmentDto,
  PaginatedResponse,
  ProgramDto,
  SemesterDto,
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
  AcademicListQueryDto,
  CreateAcademicLevelDto,
  CreateAcademicYearDto,
  CreateClassGroupDto,
  CreateCourseDto,
  CreateDepartmentDto,
  CreateProgramDto,
  CreateSemesterDto,
  UpdateAcademicLevelDto,
  UpdateAcademicYearDto,
  UpdateClassGroupDto,
  UpdateCourseDto,
  UpdateDepartmentDto,
  UpdateProgramDto,
  UpdateSemesterDto,
} from './academics.dto';
import { AcademicsService } from './academics.service';

@ApiTags('Academics — Departments')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('departments')
export class DepartmentsController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated departments' })
  list(@Query() query: AcademicListQueryDto): Promise<PaginatedResponse<DepartmentDto>> {
    return this.academicsService.listDepartments(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create department' })
  create(
    @Body() dto: CreateDepartmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DepartmentDto> {
    return this.academicsService.createDepartment(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update department' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDepartmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DepartmentDto> {
    return this.academicsService.updateDepartment(id, dto, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive department without deleting historical references' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<DepartmentDto> {
    return this.academicsService.archiveDepartment(id, actor);
  }
}

@ApiTags('Academics — Programs')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('programs')
export class ProgramsController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated programs' })
  list(@Query() query: AcademicListQueryDto): Promise<PaginatedResponse<ProgramDto>> {
    return this.academicsService.listPrograms(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create program' })
  create(
    @Body() dto: CreateProgramDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProgramDto> {
    return this.academicsService.createProgram(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update program' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProgramDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProgramDto> {
    return this.academicsService.updateProgram(id, dto, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive program' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ProgramDto> {
    return this.academicsService.archiveProgram(id, actor);
  }
}

@ApiTags('Academics — Academic Years')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('academic-years')
export class AcademicYearsController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated academic years' })
  list(@Query() query: AcademicListQueryDto): Promise<PaginatedResponse<AcademicYearDto>> {
    return this.academicsService.listAcademicYears(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create academic year' })
  create(
    @Body() dto: CreateAcademicYearDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AcademicYearDto> {
    return this.academicsService.createAcademicYear(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update academic year' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAcademicYearDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AcademicYearDto> {
    return this.academicsService.updateAcademicYear(id, dto, actor);
  }

  @Post(':id/set-current')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set academic year as current active year' })
  setCurrent(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AcademicYearDto> {
    return this.academicsService.setCurrentAcademicYear(id, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive academic year' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AcademicYearDto> {
    return this.academicsService.archiveAcademicYear(id, actor);
  }
}

@ApiTags('Academics — Semesters')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('semesters')
export class SemestersController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated semesters' })
  list(@Query() query: AcademicListQueryDto): Promise<PaginatedResponse<SemesterDto>> {
    return this.academicsService.listSemesters(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create semester' })
  create(
    @Body() dto: CreateSemesterDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SemesterDto> {
    return this.academicsService.createSemester(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update semester' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSemesterDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SemesterDto> {
    return this.academicsService.updateSemester(id, dto, actor);
  }

  @Post(':id/set-current')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set semester as current active semester' })
  setCurrent(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SemesterDto> {
    return this.academicsService.setCurrentSemester(id, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive semester' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<SemesterDto> {
    return this.academicsService.archiveSemester(id, actor);
  }
}

@ApiTags('Academics — Academic Levels')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('academic-levels')
export class AcademicLevelsController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated academic levels' })
  list(@Query() query: AcademicListQueryDto): Promise<PaginatedResponse<AcademicLevelDto>> {
    return this.academicsService.listAcademicLevels(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create academic level' })
  create(
    @Body() dto: CreateAcademicLevelDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AcademicLevelDto> {
    return this.academicsService.createAcademicLevel(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update academic level' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAcademicLevelDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AcademicLevelDto> {
    return this.academicsService.updateAcademicLevel(id, dto, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive academic level' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<AcademicLevelDto> {
    return this.academicsService.archiveAcademicLevel(id, actor);
  }
}

@ApiTags('Academics — Class Groups')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('class-groups')
export class ClassGroupsController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated class groups' })
  list(@Query() query: AcademicListQueryDto): Promise<PaginatedResponse<ClassGroupDto>> {
    return this.academicsService.listClassGroups(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create class group' })
  create(
    @Body() dto: CreateClassGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ClassGroupDto> {
    return this.academicsService.createClassGroup(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update class group' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClassGroupDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ClassGroupDto> {
    return this.academicsService.updateClassGroup(id, dto, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive class group' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<ClassGroupDto> {
    return this.academicsService.archiveClassGroup(id, actor);
  }
}

@ApiTags('Academics — Courses')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Controller('courses')
export class CoursesController {
  constructor(private readonly academicsService: AcademicsService) {}

  @Get()
  @ApiOperation({ summary: 'List paginated courses' })
  list(@Query() query: AcademicListQueryDto): Promise<PaginatedResponse<CourseDto>> {
    return this.academicsService.listCourses(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create course' })
  create(
    @Body() dto: CreateCourseDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CourseDto> {
    return this.academicsService.createCourse(dto, actor);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update course' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCourseDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CourseDto> {
    return this.academicsService.updateCourse(id, dto, actor);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive course' })
  archive(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<CourseDto> {
    return this.academicsService.archiveCourse(id, actor);
  }
}
