import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { type EnvConfig, validateEnv } from './config/env.validation';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { AcademicsModule } from './modules/academics/academics.module';
import { AccessControlModule } from './modules/access-control/access-control.module';
import { JwtAuthGuard } from './modules/access-control/jwt-auth.guard';
import { PermissionsGuard } from './modules/access-control/permissions.guard';
import { RolesGuard } from './modules/access-control/roles.guard';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { CertificatesModule } from './modules/certificates/certificates.module';
import { CommunicationModule } from './modules/communication/communication.module';
import { CourseDeliveryModule } from './modules/course-delivery/course-delivery.module';
import { GradingModule } from './modules/grading/grading.module';
import { HealthModule } from './modules/health/health.module';
import { PeopleModule } from './modules/people/people.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ResultsModule } from './modules/results/results.module';
import { SettingsModule } from './modules/settings/settings.module';
import { StudentAccessModule } from './modules/student-access/student-access.module';
import { TeacherAccessModule } from './modules/teacher-access/teacher-access.module';
import { TeacherOperationsModule } from './modules/teacher-operations/teacher-operations.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      envFilePath: ['.env.local', '.env'],
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => [
        {
          name: 'default',
          ttl: configService.get('AUTH_RATE_LIMIT_TTL_MS', { infer: true }),
          limit: 120,
        },
      ],
    }),
    PrismaModule,
    AccessControlModule,
    AuditModule,
    SettingsModule,
    AuthModule,
    UsersModule,
    AcademicsModule,
    CourseDeliveryModule,
    GradingModule,
    PeopleModule,
    TeacherAccessModule,
    TeacherOperationsModule,
    ResultsModule,
    StudentAccessModule,
    CommunicationModule,
    ReportsModule,
    CertificatesModule,
    HealthModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
