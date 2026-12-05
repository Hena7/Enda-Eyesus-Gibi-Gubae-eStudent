import { Module } from '@nestjs/common';

import { OfferingScopeService } from './offering-scope.service';
import {
  AssessmentCategoriesController,
  AssessmentsController,
  AttendanceSessionsController,
  OfferingTeacherOpsController,
} from './teacher-operations.controllers';
import { TeacherOperationsService } from './teacher-operations.service';

@Module({
  controllers: [
    AssessmentCategoriesController,
    OfferingTeacherOpsController,
    AttendanceSessionsController,
    AssessmentsController,
  ],
  providers: [OfferingScopeService, TeacherOperationsService],
  exports: [OfferingScopeService, TeacherOperationsService],
})
export class TeacherOperationsModule {}
