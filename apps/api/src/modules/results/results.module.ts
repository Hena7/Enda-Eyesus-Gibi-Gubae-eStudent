import { Module } from '@nestjs/common';

import { GradingModule } from '../grading/grading.module';
import { TeacherOperationsModule } from '../teacher-operations/teacher-operations.module';
import { ResultsController } from './results.controller';
import { ResultsService } from './results.service';

@Module({
  imports: [GradingModule, TeacherOperationsModule],
  controllers: [ResultsController],
  providers: [ResultsService],
  exports: [ResultsService],
})
export class ResultsModule {}
