import { Module } from '@nestjs/common';

import {
  AcademicLevelsController,
  AcademicYearsController,
  ClassGroupsController,
  CoursesController,
  DepartmentsController,
  ProgramsController,
  SemestersController,
} from './academics.controllers';
import { AcademicsService } from './academics.service';

@Module({
  controllers: [
    DepartmentsController,
    ProgramsController,
    AcademicYearsController,
    SemestersController,
    AcademicLevelsController,
    ClassGroupsController,
    CoursesController,
  ],
  providers: [AcademicsService],
  exports: [AcademicsService],
})
export class AcademicsModule {}
