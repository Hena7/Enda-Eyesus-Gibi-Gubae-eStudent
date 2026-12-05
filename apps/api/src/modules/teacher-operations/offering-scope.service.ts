import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CourseOfferingStatus, SubmissionStatus, type CourseOffering } from '@prisma/client';

import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export interface ScopedOfferingContext {
  offering: CourseOffering & {
    course: { code: string; titleEn: string; titleAm: string };
    semester: { nameEn: string; nameAm: string };
    classGroup: { nameEn: string; nameAm: string };
  };
  actingTeacherId: string;
}

@Injectable()
export class OfferingScopeService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Verifies that the course offering exists and that a TEACHER actor holds
   * an active TeacherAssignment for that offering (SUPER_ADMIN has oversight access).
   */
  async verifyOfferingAccess(
    actor: AuthenticatedUser,
    offeringId: string,
    options: { requireTeacherActorId?: boolean; requireMutableGrades?: boolean } = {},
  ): Promise<ScopedOfferingContext> {
    const offering = await this.prisma.courseOffering.findUnique({
      where: { id: offeringId },
      include: {
        course: { select: { code: true, titleEn: true, titleAm: true } },
        semester: { select: { nameEn: true, nameAm: true } },
        classGroup: { select: { nameEn: true, nameAm: true } },
      },
    });

    if (!offering) {
      throw new NotFoundException('Course offering not found.');
    }
    if (offering.status === CourseOfferingStatus.ARCHIVED) {
      throw new BadRequestException('Archived course offerings are read-only.');
    }

    if (actor.roleCode === 'TEACHER') {
      if (!actor.teacherProfile) {
        throw new ForbiddenException('No active teacher profile linked to this account.');
      }

      const assignment = await this.prisma.teacherAssignment.findFirst({
        where: {
          teacherId: actor.teacherProfile.id,
          courseOfferingId: offeringId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!assignment) {
        throw new ForbiddenException('You are not assigned to this course offering.');
      }

      if (options.requireMutableGrades) {
        const blockingSubmission = await this.prisma.resultSubmission.findFirst({
          where: {
            courseOfferingId: offeringId,
            status: {
              in: [
                SubmissionStatus.SUBMITTED,
                SubmissionStatus.APPROVED,
                SubmissionStatus.PUBLISHED,
              ],
            },
          },
          select: { id: true, status: true },
        });
        if (blockingSubmission) {
          throw new ConflictException(
            `Course offering records are locked because a submission is ${blockingSubmission.status}.`,
          );
        }
      }

      return { offering, actingTeacherId: actor.teacherProfile.id };
    }

    if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Insufficient permissions for course offering operations.');
    }

    if (!options.requireTeacherActorId) {
      const anyAssignment = await this.prisma.teacherAssignment.findFirst({
        where: { courseOfferingId: offeringId, isActive: true },
        select: { teacherId: true },
      });
      return {
        offering,
        actingTeacherId: actor.teacherProfile?.id ?? anyAssignment?.teacherId ?? '',
      };
    }

    if (actor.teacherProfile?.id) {
      return { offering, actingTeacherId: actor.teacherProfile.id };
    }

    const primaryAssignment = await this.prisma.teacherAssignment.findFirst({
      where: { courseOfferingId: offeringId, isActive: true },
      orderBy: { assignedAt: 'asc' },
      select: { teacherId: true },
    });

    if (!primaryAssignment) {
      throw new BadRequestException(
        'Assign a teacher to this course offering before creating teacher records.',
      );
    }

    return { offering, actingTeacherId: primaryAssignment.teacherId };
  }
}
