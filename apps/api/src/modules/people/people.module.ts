import { Module } from '@nestjs/common';

import { CodeSequenceService } from './code-sequence.service';
import { StudentsController, TeachersController } from './people.controllers';
import { PeopleService } from './people.service';

@Module({
  controllers: [StudentsController, TeachersController],
  providers: [PeopleService, CodeSequenceService],
  exports: [PeopleService, CodeSequenceService],
})
export class PeopleModule {}
