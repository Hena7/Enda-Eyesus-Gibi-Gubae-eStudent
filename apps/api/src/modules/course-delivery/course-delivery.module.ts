import { Module } from '@nestjs/common';

import {
  CourseOfferingsController,
  EnrollmentsController,
  TeacherAssignmentsController,
} from './course-delivery.controllers';
import { CourseDeliveryService } from './course-delivery.service';

@Module({
  controllers: [CourseOfferingsController, TeacherAssignmentsController, EnrollmentsController],
  providers: [CourseDeliveryService],
  exports: [CourseDeliveryService],
})
export class CourseDeliveryModule {}
