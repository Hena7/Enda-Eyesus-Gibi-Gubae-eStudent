import type {
  AnnouncementDto,
  NotificationDto,
  NotificationListResponseDto,
} from '@estudent/contracts';
import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AnnouncementAudience, AnnouncementStatus, type Prisma } from '@prisma/client';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { buildPaginatedResponse, getPaginationParams } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { NotificationsQueryDto } from '../student-access/student-access.dto';

type AnnouncementRow = Prisma.AnnouncementGetPayload<Record<string, never>>;
type NotificationRow = Prisma.NotificationGetPayload<Record<string, never>>;

@Injectable()
export class CommunicationService {
  constructor(private readonly prisma: PrismaService) {}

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
}

@Module({
  controllers: [CommunicationController],
  providers: [CommunicationService],
  exports: [CommunicationService],
})
export class CommunicationModule {}
