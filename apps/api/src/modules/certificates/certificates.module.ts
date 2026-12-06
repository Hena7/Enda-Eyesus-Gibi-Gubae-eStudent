import {
  CERTIFICATE_TEMPLATE_TYPES,
  type CertificateTemplateDto,
  type IssuedCertificateAdminDto,
  type PaginatedResponse,
  type PublicCertificateVerificationDto,
} from '@estudent/contracts';
import {
  BadRequestException,
  Body,
  ConflictException,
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
  Res,
} from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CertificateStatus,
  CertificateTemplateType,
  CourseResultStatus,
  NotificationType,
  type Prisma,
} from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  buildPaginatedResponse,
  getPaginationParams,
  PaginationQueryDto,
} from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import {
  renderCertificatePdfBuffer,
  type CertificatePdfInput,
} from '../../common/utils/pdf-document.util';
import { rethrowPrismaConstraintError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CodeSequenceService } from '../people/code-sequence.service';
import { PeopleModule } from '../people/people.module';

export class CreateCertificateTemplateDto {
  @ApiProperty({ example: 'COURSE-CERT' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nameEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  nameAm!: string;

  @ApiProperty({ enum: CERTIFICATE_TEMPLATE_TYPES })
  @IsEnum(CertificateTemplateType)
  templateType!: CertificateTemplateType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  layoutConfigJson?: Record<string, unknown>;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  headerTextAm!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  headerTextEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  bodyTemplateAm!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  bodyTemplateEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  signatoryTitleAm!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  signatoryTitleEn!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateCertificateTemplateDto extends PartialType(CreateCertificateTemplateDto) {}

export class IssueCertificateDto {
  @ApiProperty()
  @IsUUID()
  studentId!: string;

  @ApiProperty()
  @IsUUID()
  templateId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicLevelId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseOfferingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  issueDate?: string;
}

export class RevokeCertificateDto {
  @ApiProperty({ example: 'Issued to wrong course offering record.' })
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  revokedReason!: string;
}

const CERTIFICATE_INCLUDE = {
  student: {
    select: {
      id: true,
      userId: true,
      studentCode: true,
      firstNameEn: true,
      lastNameEn: true,
      firstNameAm: true,
      lastNameAm: true,
    },
  },
  template: {
    select: {
      code: true,
      nameEn: true,
      nameAm: true,
      templateType: true,
      headerTextEn: true,
      headerTextAm: true,
      bodyTemplateEn: true,
      bodyTemplateAm: true,
      signatoryTitleEn: true,
      signatoryTitleAm: true,
    },
  },
  program: { select: { nameEn: true, nameAm: true } },
  academicLevel: { select: { nameEn: true, nameAm: true } },
  courseOffering: {
    select: { course: { select: { titleEn: true, titleAm: true } } },
  },
} as const;

type CertificateWithRelations = Prisma.CertificateGetPayload<{
  include: typeof CERTIFICATE_INCLUDE;
}>;

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly codeSequenceService: CodeSequenceService,
  ) {}

  private toTemplateDto(
    row: Prisma.CertificateTemplateGetPayload<Record<string, never>>,
  ): CertificateTemplateDto {
    return {
      id: row.id,
      code: row.code,
      nameEn: row.nameEn,
      nameAm: row.nameAm,
      templateType: row.templateType,
      layoutConfigJson: row.layoutConfigJson as Record<string, unknown>,
      headerTextAm: row.headerTextAm,
      headerTextEn: row.headerTextEn,
      bodyTemplateAm: row.bodyTemplateAm,
      bodyTemplateEn: row.bodyTemplateEn,
      signatoryTitleAm: row.signatoryTitleAm,
      signatoryTitleEn: row.signatoryTitleEn,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toIssuedDto(cert: CertificateWithRelations): IssuedCertificateAdminDto {
    return {
      id: cert.id,
      certificateNumber: cert.certificateNumber,
      verificationToken: cert.verificationToken,
      templateCode: cert.template.code,
      templateNameEn: cert.template.nameEn,
      templateNameAm: cert.template.nameAm,
      templateType: cert.template.templateType,
      headerTextEn: cert.template.headerTextEn,
      headerTextAm: cert.template.headerTextAm,
      bodyTextEn: cert.template.bodyTemplateEn,
      bodyTextAm: cert.template.bodyTemplateAm,
      signatoryTitleEn: cert.template.signatoryTitleEn,
      signatoryTitleAm: cert.template.signatoryTitleAm,
      programNameEn: cert.program?.nameEn ?? null,
      programNameAm: cert.program?.nameAm ?? null,
      levelNameEn: cert.academicLevel?.nameEn ?? null,
      levelNameAm: cert.academicLevel?.nameAm ?? null,
      courseTitleEn: cert.courseOffering?.course.titleEn ?? null,
      courseTitleAm: cert.courseOffering?.course.titleAm ?? null,
      issueDate: cert.issueDate.toISOString(),
      status: cert.status,
      revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
      revokedReason: cert.revokedReason,
      studentId: cert.studentId,
      studentCode: cert.student.studentCode,
      studentNameEn: `${cert.student.firstNameEn} ${cert.student.lastNameEn}`,
      studentNameAm: `${cert.student.firstNameAm} ${cert.student.lastNameAm}`,
      createdAt: cert.createdAt.toISOString(),
    };
  }

  async listTemplates(): Promise<CertificateTemplateDto[]> {
    const rows = await this.prisma.certificateTemplate.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toTemplateDto(r));
  }

  async createTemplate(
    actor: AuthenticatedUser,
    dto: CreateCertificateTemplateDto,
  ): Promise<CertificateTemplateDto> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.certificateTemplate.create({
          data: {
            code: dto.code.trim().toUpperCase(),
            nameEn: dto.nameEn.trim(),
            nameAm: dto.nameAm.trim(),
            templateType: dto.templateType,
            layoutConfigJson: (dto.layoutConfigJson ?? {
              accent: '#702C36',
              border: '#B08D48',
            }) as Prisma.InputJsonValue,
            headerTextAm: dto.headerTextAm.trim(),
            headerTextEn: dto.headerTextEn.trim(),
            bodyTemplateAm: dto.bodyTemplateAm.trim(),
            bodyTemplateEn: dto.bodyTemplateEn.trim(),
            signatoryTitleAm: dto.signatoryTitleAm.trim(),
            signatoryTitleEn: dto.signatoryTitleEn.trim(),
            isActive: dto.isActive ?? true,
            createdById: actor.id,
          },
        });

        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'CERTIFICATE_TEMPLATE_CREATED',
            entityType: 'CertificateTemplate',
            entityId: row.id,
            afterJson: { code: row.code, templateType: row.templateType },
          },
          tx,
        );
        return row;
      });
      return this.toTemplateDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'Certificate template code already exists.');
    }
  }

  async updateTemplate(
    actor: AuthenticatedUser,
    id: string,
    dto: UpdateCertificateTemplateDto,
  ): Promise<CertificateTemplateDto> {
    const existing = await this.prisma.certificateTemplate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Certificate template not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.certificateTemplate.update({
        where: { id },
        data: {
          ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
          ...(dto.nameAm !== undefined ? { nameAm: dto.nameAm.trim() } : {}),
          ...(dto.templateType !== undefined ? { templateType: dto.templateType } : {}),
          ...(dto.layoutConfigJson !== undefined
            ? { layoutConfigJson: dto.layoutConfigJson as Prisma.InputJsonValue }
            : {}),
          ...(dto.headerTextEn !== undefined ? { headerTextEn: dto.headerTextEn.trim() } : {}),
          ...(dto.headerTextAm !== undefined ? { headerTextAm: dto.headerTextAm.trim() } : {}),
          ...(dto.bodyTemplateEn !== undefined
            ? { bodyTemplateEn: dto.bodyTemplateEn.trim() }
            : {}),
          ...(dto.bodyTemplateAm !== undefined
            ? { bodyTemplateAm: dto.bodyTemplateAm.trim() }
            : {}),
          ...(dto.signatoryTitleEn !== undefined
            ? { signatoryTitleEn: dto.signatoryTitleEn.trim() }
            : {}),
          ...(dto.signatoryTitleAm !== undefined
            ? { signatoryTitleAm: dto.signatoryTitleAm.trim() }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'CERTIFICATE_TEMPLATE_UPDATED',
          entityType: 'CertificateTemplate',
          entityId: row.id,
        },
        tx,
      );
      return row;
    });
    return this.toTemplateDto(updated);
  }

  async listCertificates(
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<IssuedCertificateAdminDto>> {
    const { skip, take } = getPaginationParams(query);
    const search = query.search?.trim();
    const where: Prisma.CertificateWhereInput = search
      ? {
          OR: [
            { certificateNumber: { contains: search, mode: 'insensitive' } },
            { student: { studentCode: { contains: search, mode: 'insensitive' } } },
            { student: { firstNameEn: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {};

    const [rows, total] = await Promise.all([
      this.prisma.certificate.findMany({
        where,
        include: CERTIFICATE_INCLUDE,
        orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.certificate.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toIssuedDto(r)),
      total,
      query,
    );
  }

  async issueCertificate(
    actor: AuthenticatedUser,
    dto: IssueCertificateDto,
  ): Promise<IssuedCertificateAdminDto> {
    const issueDate = dto.issueDate ? new Date(dto.issueDate) : new Date();
    if (Number.isNaN(issueDate.getTime())) {
      throw new BadRequestException('Invalid issueDate.');
    }

    const createdId = await this.prisma.$transaction(async (tx) => {
      const [student, template] = await Promise.all([
        tx.student.findUnique({ where: { id: dto.studentId } }),
        tx.certificateTemplate.findUnique({ where: { id: dto.templateId } }),
      ]);
      if (!student) throw new NotFoundException('Student not found.');
      if (!template || !template.isActive) {
        throw new NotFoundException('Active certificate template not found.');
      }

      let courseTitleEn: string | null = null;
      let courseTitleAm: string | null = null;
      if (dto.courseOfferingId) {
        const passedPublished = await tx.courseResult.findFirst({
          where: {
            courseOfferingId: dto.courseOfferingId,
            enrollment: { studentId: student.id },
            status: CourseResultStatus.PUBLISHED,
            isPassed: true,
          },
          include: {
            courseOffering: { select: { course: { select: { titleEn: true, titleAm: true } } } },
          },
        });
        if (!passedPublished) {
          throw new BadRequestException(
            'Course completion certificate requires a PUBLISHED passing CourseResult for this offering.',
          );
        }
        courseTitleEn = passedPublished.courseOffering.course.titleEn;
        courseTitleAm = passedPublished.courseOffering.course.titleAm;
      }

      const certNum = await this.codeSequenceService.generateCertificateNumber(
        tx,
        issueDate.getUTCFullYear(),
      );
      const verificationToken = randomBytes(16).toString('hex');

      const holderNameEn = `${student.firstNameEn} ${student.lastNameEn}`;
      const holderNameAm = `${student.firstNameAm} ${student.lastNameAm}`;

      const cert = await tx.certificate.create({
        data: {
          certificateNumber: certNum,
          verificationToken,
          studentId: student.id,
          templateId: template.id,
          programId: dto.programId ?? student.currentProgramId ?? null,
          academicLevelId: dto.academicLevelId ?? student.currentAcademicLevelId ?? null,
          courseOfferingId: dto.courseOfferingId ?? null,
          issueDate,
          status: CertificateStatus.ISSUED,
          issuedById: actor.id,
          snapshotPayloadJson: {
            certificateNumber: certNum,
            holderNameEn,
            holderNameAm,
            awardTitleEn: template.headerTextEn,
            awardTitleAm: template.headerTextAm,
            courseTitleEn,
            courseTitleAm,
            issueDate: issueDate.toISOString().slice(0, 10),
          },
        },
      });

      await tx.notification.create({
        data: {
          userId: student.userId,
          type: NotificationType.SYSTEM,
          titleEn: `Official Certificate Issued: ${cert.certificateNumber}`,
          titleAm: `የምስክር ወረቀት ተሰጥቷል: ${cert.certificateNumber}`,
          messageEn: `Your ${template.nameEn} (${cert.certificateNumber}) has been issued.`,
          messageAm: `የ${template.nameAm} (${cert.certificateNumber}) ተሰጥቶዎታል።`,
          referenceType: 'Certificate',
          referenceId: cert.id,
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'CERTIFICATE_ISSUED',
          entityType: 'Certificate',
          entityId: cert.id,
          afterJson: {
            certificateNumber: cert.certificateNumber,
            studentId: student.id,
            templateId: template.id,
          },
        },
        tx,
      );

      return cert.id;
    });

    const loaded = await this.prisma.certificate.findUnique({
      where: { id: createdId },
      include: CERTIFICATE_INCLUDE,
    });
    if (!loaded) throw new NotFoundException('Certificate not found after creation.');
    return this.toIssuedDto(loaded);
  }

  async revokeCertificate(
    actor: AuthenticatedUser,
    id: string,
    dto: RevokeCertificateDto,
  ): Promise<IssuedCertificateAdminDto> {
    const existing = await this.prisma.certificate.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Certificate not found.');
    if (existing.status === CertificateStatus.REVOKED) {
      throw new ConflictException('Certificate is already revoked.');
    }

    const reason = dto.revokedReason.trim();
    await this.prisma.$transaction(async (tx) => {
      await tx.certificate.update({
        where: { id },
        data: {
          status: CertificateStatus.REVOKED,
          revokedAt: new Date(),
          revokedReason: reason,
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'CERTIFICATE_REVOKED',
          entityType: 'Certificate',
          entityId: id,
          reason,
        },
        tx,
      );
    });

    const reloaded = await this.prisma.certificate.findUnique({
      where: { id },
      include: CERTIFICATE_INCLUDE,
    });
    if (!reloaded) throw new NotFoundException('Certificate not found.');
    return this.toIssuedDto(reloaded);
  }

  async renderCertificatePdfForActor(
    actor: AuthenticatedUser,
    id: string,
  ): Promise<{ filename: string; buffer: Buffer }> {
    const cert = await this.prisma.certificate.findUnique({
      where: { id },
      include: CERTIFICATE_INCLUDE,
    });
    if (!cert) throw new NotFoundException('Certificate not found.');

    if (actor.roleCode === 'STUDENT') {
      if (!actor.studentProfile || cert.studentId !== actor.studentProfile.id) {
        throw new ForbiddenException('You can only download your own certificate.');
      }
    } else if (actor.roleCode !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Access denied.');
    }

    const input: CertificatePdfInput = {
      certificateNumber: cert.certificateNumber,
      verificationToken: cert.verificationToken,
      status: cert.status,
      issueDate: cert.issueDate.toISOString().slice(0, 10),
      revokedReason: cert.revokedReason,
      studentCode: cert.student.studentCode,
      studentNameEn: `${cert.student.firstNameEn} ${cert.student.lastNameEn}`,
      studentNameAm: `${cert.student.firstNameAm} ${cert.student.lastNameAm}`,
      headerTextEn: cert.template.headerTextEn,
      headerTextAm: cert.template.headerTextAm,
      bodyTextEn: cert.template.bodyTemplateEn,
      bodyTextAm: cert.template.bodyTemplateAm,
      signatoryTitleEn: cert.template.signatoryTitleEn,
      signatoryTitleAm: cert.template.signatoryTitleAm,
      programNameEn: cert.program?.nameEn ?? null,
      programNameAm: cert.program?.nameAm ?? null,
      levelNameEn: cert.academicLevel?.nameEn ?? null,
      levelNameAm: cert.academicLevel?.nameAm ?? null,
      courseTitleEn: cert.courseOffering?.course.titleEn ?? null,
      courseTitleAm: cert.courseOffering?.course.titleAm ?? null,
    };

    const buffer = await renderCertificatePdfBuffer(input);
    return { filename: `${cert.certificateNumber}.pdf`, buffer };
  }

  async verifyPublicCertificate(tokenOrNumber: string): Promise<PublicCertificateVerificationDto> {
    const cleaned = tokenOrNumber.trim();
    const institutionBase = {
      institutionNameEn: 'Enda Eyesus Gibi Gubae eStudent',
      institutionNameAm: 'እንዳ ኢየሱስ ግቢ ጉባኤ eStudent',
    };

    if (!cleaned || cleaned.length > 64) {
      return { found: false, ...institutionBase };
    }

    const cert = await this.prisma.certificate.findFirst({
      where: {
        OR: [{ verificationToken: cleaned }, { certificateNumber: cleaned.toUpperCase() }],
      },
      include: {
        student: {
          select: {
            firstNameEn: true,
            lastNameEn: true,
            firstNameAm: true,
            lastNameAm: true,
          },
        },
        template: {
          select: {
            headerTextEn: true,
            headerTextAm: true,
          },
        },
      },
    });

    if (!cert) {
      return { found: false, ...institutionBase };
    }

    const snap =
      typeof cert.snapshotPayloadJson === 'object' && cert.snapshotPayloadJson !== null
        ? (cert.snapshotPayloadJson as Record<string, unknown>)
        : {};

    return {
      found: true,
      status: cert.status,
      certificateNumber: cert.certificateNumber,
      holderNameEn:
        typeof snap.holderNameEn === 'string'
          ? snap.holderNameEn
          : `${cert.student.firstNameEn} ${cert.student.lastNameEn}`,
      holderNameAm:
        typeof snap.holderNameAm === 'string'
          ? snap.holderNameAm
          : `${cert.student.firstNameAm} ${cert.student.lastNameAm}`,
      awardTitleEn:
        typeof snap.awardTitleEn === 'string' ? snap.awardTitleEn : cert.template.headerTextEn,
      awardTitleAm:
        typeof snap.awardTitleAm === 'string' ? snap.awardTitleAm : cert.template.headerTextAm,
      ...institutionBase,
      issueDate: cert.issueDate.toISOString().slice(0, 10),
      revokedReason: cert.revokedReason,
    };
  }
}

@ApiTags('Certificates & Verification')
@Controller()
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  @ApiBearerAuth()
  @Roles('SUPER_ADMIN')
  @Get('certificate-templates')
  @ApiOperation({ summary: 'List certificate templates' })
  listTemplates(): Promise<CertificateTemplateDto[]> {
    return this.certificatesService.listTemplates();
  }

  @ApiBearerAuth()
  @Roles('SUPER_ADMIN')
  @Post('certificate-templates')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a bilingual AM/EN certificate template' })
  createTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: CreateCertificateTemplateDto,
  ): Promise<CertificateTemplateDto> {
    return this.certificatesService.createTemplate(actor, dto);
  }

  @ApiBearerAuth()
  @Roles('SUPER_ADMIN')
  @Patch('certificate-templates/:id')
  @ApiOperation({ summary: 'Update a certificate template' })
  updateTemplate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCertificateTemplateDto,
  ): Promise<CertificateTemplateDto> {
    return this.certificatesService.updateTemplate(actor, id, dto);
  }

  @ApiBearerAuth()
  @Roles('SUPER_ADMIN')
  @Get('certificates')
  @ApiOperation({ summary: 'List issued and revoked certificates' })
  listCertificates(
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponse<IssuedCertificateAdminDto>> {
    return this.certificatesService.listCertificates(query);
  }

  @ApiBearerAuth()
  @Roles('SUPER_ADMIN')
  @Post('certificates')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Issue an immutable certificate snapshot with verification token' })
  issueCertificate(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: IssueCertificateDto,
  ): Promise<IssuedCertificateAdminDto> {
    return this.certificatesService.issueCertificate(actor, dto);
  }

  @ApiBearerAuth()
  @Roles('SUPER_ADMIN')
  @Post('certificates/:id/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke an issued certificate with audited reason' })
  revokeCertificate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RevokeCertificateDto,
  ): Promise<IssuedCertificateAdminDto> {
    return this.certificatesService.revokeCertificate(actor, id, dto);
  }

  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'STUDENT')
  @Get('certificates/:id/pdf')
  @ApiOperation({ summary: 'Download rendered certificate PDF' })
  async downloadCertificatePdf(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, buffer } = await this.certificatesService.renderCertificatePdfForActor(
      actor,
      id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @Get('public/certificates/verify/:tokenOrNumber')
  @ApiOperation({
    summary: 'Public rate-limited certificate verification returning minimal non-sensitive fields',
  })
  verifyPublicCertificate(
    @Param('tokenOrNumber') tokenOrNumber: string,
  ): Promise<PublicCertificateVerificationDto> {
    return this.certificatesService.verifyPublicCertificate(tokenOrNumber);
  }
}

@Module({
  imports: [PeopleModule],
  controllers: [CertificatesController],
  providers: [CertificatesService],
  exports: [CertificatesService],
})
export class CertificatesModule {}
