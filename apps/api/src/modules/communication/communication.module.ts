import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_PRIORITIES,
  ANNOUNCEMENT_STATUSES,
  type AnnouncementDto,
  type NotificationDto,
  type NotificationListResponseDto,
} from '@estudent/contracts';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  PartialType,
} from '@nestjs/swagger';
import {
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementStatus,
  NotificationType,
  UserStatus,
  type Prisma,
} from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { buildPaginatedResponse, getPaginationParams } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsQueryDto } from '../student-access/student-access.dto';

export class CreateAnnouncementDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleAm!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  bodyEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  bodyAm!: string;

  @ApiProperty({ enum: ANNOUNCEMENT_AUDIENCES })
  @IsEnum(AnnouncementAudience)
  audienceType!: AnnouncementAudience;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  targetId?: string;

  @ApiPropertyOptional({ enum: ANNOUNCEMENT_PRIORITIES, default: 'NORMAL' })
  @IsOptional()
  @IsEnum(AnnouncementPriority)
  priority?: AnnouncementPriority;

  @ApiPropertyOptional({ enum: ANNOUNCEMENT_STATUSES, default: 'PUBLISHED' })
  @IsOptional()
  @IsEnum(AnnouncementStatus)
  status?: AnnouncementStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class UpdateAnnouncementDto extends PartialType(CreateAnnouncementDto) {}

type AnnouncementRow = Prisma.AnnouncementGetPayload<Record<string, never>>;
type NotificationRow = Prisma.NotificationGetPayload<Record<string, never>>;

@Injectable()
export class CommunicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private toNotificationDto(row: NotificationRow): NotificationDto {
    return {
      id: row.id,
      type: row.type,
      titleEn: row.titleEn,
      titleAm: row.titleAm,
      messageEn: row.messageEn,
      messageAm: row.messageAm,
      referenceType: row.referenceType,
      referenceId: row.referenceId,
      isRead: row.isRead,
      readAt: row.readAt ? row.readAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private toAnnouncementDto(row: AnnouncementRow): AnnouncementDto {
    return {
      id: row.id,
      titleEn: row.titleEn,
      titleAm: row.titleAm,
      bodyEn: row.bodyEn,
      bodyAm: row.bodyAm,
      audienceType: row.audienceType,
      targetId: row.targetId,
      priority: row.priority,
      status: row.status,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listMyNotifications(
    actor: AuthenticatedUser,
    query: NotificationsQueryDto,
  ): Promise<NotificationListResponseDto> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.NotificationWhereInput = {
      userId: actor.id,
      ...(query.unreadOnly ? { isRead: false } : {}),
    };

    const [rows, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId: actor.id, isRead: false } }),
    ]);

    const paginated = buildPaginatedResponse(
      rows.map((r) => this.toNotificationDto(r)),
      total,
      query,
    );

    return {
      unreadCount,
      items: paginated.data,
      meta: paginated.meta,
    };
  }

  async markNotificationRead(
    actor: AuthenticatedUser,
    notificationId: string,
  ): Promise<NotificationDto> {
    const found = await this.prisma.notification.findUnique({ where: { id: notificationId } });
    if (!found) {
      throw new NotFoundException('Notification not found.');
    }
    if (found.userId !== actor.id) {
      throw new ForbiddenException('You can only update your own notifications.');
    }

    if (found.isRead) {
      return this.toNotificationDto(found);
    }

    const updated = await this.prisma.notification.update({
      where: { id: found.id },
      data: { isRead: true, readAt: new Date() },
    });
    return this.toNotificationDto(updated);
  }

  async markAllNotificationsRead(actor: AuthenticatedUser): Promise<{ updatedCount: number }> {
    const res = await this.prisma.notification.updateMany({
      where: { userId: actor.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { updatedCount: res.count };
  }

  async listVisibleAnnouncements(actor: AuthenticatedUser): Promise<AnnouncementDto[]> {
    const now = new Date();
    const audienceOr: Prisma.AnnouncementWhereInput[] = [
      { audienceType: AnnouncementAudience.ALL },
    ];

    if (actor.roleCode === 'SUPER_ADMIN') {
      audienceOr.push({ audienceType: AnnouncementAudience.SUPER_ADMIN });
    } else if (actor.roleCode === 'TEACHER') {
      audienceOr.push({ audienceType: AnnouncementAudience.TEACHER });
      if (actor.teacherProfile) {
        const assignments = await this.prisma.teacherAssignment.findMany({
          where: { teacherId: actor.teacherProfile.id, isActive: true },
          select: { courseOfferingId: true },
        });
        const offeringIds = assignments.map((a) => a.courseOfferingId);
        if (offeringIds.length > 0) {
          audienceOr.push({
            audienceType: AnnouncementAudience.COURSE_OFFERING,
            targetId: { in: offeringIds },
          });
        }
      }
    } else {
      audienceOr.push({ audienceType: AnnouncementAudience.STUDENT });
      if (actor.studentProfile) {
        const student = await this.prisma.student.findUnique({
          where: { id: actor.studentProfile.id },
          select: {
            currentProgramId: true,
            currentClassGroupId: true,
            enrollments: {
              where: { status: 'ENROLLED' },
              select: { courseOfferingId: true },
            },
          },
        });
        if (student?.currentProgramId) {
          audienceOr.push({
            audienceType: AnnouncementAudience.PROGRAM,
            targetId: student.currentProgramId,
          });
        }
        if (student?.currentClassGroupId) {
          audienceOr.push({
            audienceType: AnnouncementAudience.CLASS_GROUP,
            targetId: student.currentClassGroupId,
          });
        }
        const offeringIds = (student?.enrollments ?? []).map((e) => e.courseOfferingId);
        if (offeringIds.length > 0) {
          audienceOr.push({
            audienceType: AnnouncementAudience.COURSE_OFFERING,
            targetId: { in: offeringIds },
          });
        }
      }
    }

    const rows = await this.prisma.announcement.findMany({
      where: {
        status: AnnouncementStatus.PUBLISHED,
        AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, { OR: audienceOr }],
      },
      orderBy: [{ priority: 'desc' }, { publishedAt: 'desc' }, { createdAt: 'desc' }],
      take: 50,
    });

    return rows.map((r) => this.toAnnouncementDto(r));
  }

  async listAllAnnouncementsForAdmin(): Promise<AnnouncementDto[]> {
    const rows = await this.prisma.announcement.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: 100,
    });
    return rows.map((r) => this.toAnnouncementDto(r));
  }

  async createAnnouncement(
    actor: AuthenticatedUser,
    dto: CreateAnnouncementDto,
  ): Promise<AnnouncementDto> {
    const status = dto.status ?? AnnouncementStatus.PUBLISHED;
    const now = new Date();
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.announcement.create({
        data: {
          titleEn: dto.titleEn.trim(),
          titleAm: dto.titleAm.trim(),
          bodyEn: dto.bodyEn.trim(),
          bodyAm: dto.bodyAm.trim(),
          audienceType: dto.audienceType,
          targetId: dto.targetId ?? null,
          priority: dto.priority ?? AnnouncementPriority.NORMAL,
          status,
          publishedById: actor.id,
          publishedAt: status === AnnouncementStatus.PUBLISHED ? now : null,
          expiresAt,
        },
      });

      if (
        status === AnnouncementStatus.PUBLISHED &&
        (row.audienceType === AnnouncementAudience.ALL ||
          row.audienceType === AnnouncementAudience.STUDENT ||
          row.audienceType === AnnouncementAudience.TEACHER)
      ) {
        const recipients = await tx.user.findMany({
          where: {
            status: UserStatus.ACTIVE,
            ...(row.audienceType === AnnouncementAudience.STUDENT
              ? { role: { code: 'STUDENT' } }
              : row.audienceType === AnnouncementAudience.TEACHER
                ? { role: { code: 'TEACHER' } }
                : {}),
          },
          select: { id: true },
          take: 1000,
        });

        for (const rec of recipients) {
          await tx.notification.create({
            data: {
              userId: rec.id,
              type: NotificationType.ANNOUNCEMENT,
              titleEn: row.titleEn,
              titleAm: row.titleAm,
              messageEn: row.bodyEn.slice(0, 240),
              messageAm: row.bodyAm.slice(0, 240),
              referenceType: 'Announcement',
              referenceId: row.id,
            },
          });
        }
      }

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ANNOUNCEMENT_CREATED',
          entityType: 'Announcement',
          entityId: row.id,
          afterJson: { audienceType: row.audienceType, status: row.status },
        },
        tx,
      );

      return row;
    });

    return this.toAnnouncementDto(created);
  }

  async updateAnnouncement(
    actor: AuthenticatedUser,
    id: string,
    dto: UpdateAnnouncementDto,
  ): Promise<AnnouncementDto> {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Announcement not found.');

    const nextStatus = dto.status ?? existing.status;
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.announcement.update({
        where: { id },
        data: {
          ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn.trim() } : {}),
          ...(dto.titleAm !== undefined ? { titleAm: dto.titleAm.trim() } : {}),
          ...(dto.bodyEn !== undefined ? { bodyEn: dto.bodyEn.trim() } : {}),
          ...(dto.bodyAm !== undefined ? { bodyAm: dto.bodyAm.trim() } : {}),
          ...(dto.audienceType !== undefined ? { audienceType: dto.audienceType } : {}),
          ...(dto.targetId !== undefined ? { targetId: dto.targetId } : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(nextStatus === AnnouncementStatus.PUBLISHED && !existing.publishedAt
            ? { publishedAt: new Date() }
            : {}),
          ...(dto.expiresAt !== undefined
            ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null }
            : {}),
        },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ANNOUNCEMENT_UPDATED',
          entityType: 'Announcement',
          entityId: row.id,
          afterJson: { status: row.status },
        },
        tx,
      );
      return row;
    });

    return this.toAnnouncementDto(updated);
  }
}

@ApiTags('Communication & Notifications')
@ApiBearerAuth()
@Controller()
export class CommunicationController {
  constructor(private readonly communicationService: CommunicationService) {}

  @Roles('SUPER_ADMIN', 'TEACHER', 'STUDENT')
  @Get('notifications')
  @ApiOperation({ summary: 'List authenticated user notifications (self-only)' })
  listMyNotifications(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: NotificationsQueryDto,
  ): Promise<NotificationListResponseDto> {
    return this.communicationService.listMyNotifications(user, query);
  }

  @Roles('SUPER_ADMIN', 'TEACHER', 'STUDENT')
  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Mark an individual own notification as read' })
  markNotificationRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NotificationDto> {
    return this.communicationService.markNotificationRead(user, id);
  }

  @Roles('SUPER_ADMIN', 'TEACHER', 'STUDENT')
  @Patch('notifications/read-all')
  @ApiOperation({ summary: 'Mark all unread notifications for the authenticated user as read' })
  markAllNotificationsRead(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ updatedCount: number }> {
    return this.communicationService.markAllNotificationsRead(user);
  }

  @Roles('SUPER_ADMIN', 'TEACHER', 'STUDENT')
  @Get('announcements')
  @ApiOperation({ summary: 'List published announcements visible to the authenticated user' })
  listAnnouncements(@CurrentUser() user: AuthenticatedUser): Promise<AnnouncementDto[]> {
    return this.communicationService.listVisibleAnnouncements(user);
  }

  @Roles('SUPER_ADMIN')
  @Get('admin/announcements')
  @ApiOperation({ summary: 'List all announcements (including drafts/archived) for Super Admin' })
  listAdminAnnouncements(): Promise<AnnouncementDto[]> {
    return this.communicationService.listAllAnnouncementsForAdmin();
  }

  @Roles('SUPER_ADMIN')
  @Post('announcements')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a role/cohort-targeted announcement (Super Admin only)' })
  createAnnouncement(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAnnouncementDto,
  ): Promise<AnnouncementDto> {
    return this.communicationService.createAnnouncement(user, dto);
  }

  @Roles('SUPER_ADMIN')
  @Patch('announcements/:id')
  @ApiOperation({ summary: 'Update or publish/archive an announcement (Super Admin only)' })
  updateAnnouncement(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnnouncementDto,
  ): Promise<AnnouncementDto> {
    return this.communicationService.updateAnnouncement(user, id, dto);
  }
}

@Module({
  controllers: [CommunicationController],
  providers: [CommunicationService],
  exports: [CommunicationService],
})
export class CommunicationModule {}
