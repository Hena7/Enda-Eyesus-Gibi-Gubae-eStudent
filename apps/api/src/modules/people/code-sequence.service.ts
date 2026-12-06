import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

export interface CodeFormatConfig {
  prefix: string;
  padLength: number;
  includeYear: boolean;
}

const DEFAULT_STUDENT_FORMAT: CodeFormatConfig = {
  prefix: 'EEGG',
  padLength: 4,
  includeYear: true,
};

const DEFAULT_TEACHER_FORMAT: CodeFormatConfig = {
  prefix: 'TCH',
  padLength: 4,
  includeYear: true,
};

@Injectable()
export class CodeSequenceService {
  private async readFormat(
    tx: Prisma.TransactionClient,
    settingKey: string,
    fallback: CodeFormatConfig,
  ): Promise<CodeFormatConfig> {
    const setting = await tx.systemSetting.findUnique({ where: { key: settingKey } });
    if (!setting || typeof setting.valueJson !== 'object' || setting.valueJson === null) {
      return fallback;
    }
    const raw = setting.valueJson as Record<string, unknown>;
    return {
      prefix:
        typeof raw.prefix === 'string' && raw.prefix.trim().length > 0
          ? raw.prefix.trim().toUpperCase()
          : fallback.prefix,
      padLength:
        typeof raw.padLength === 'number' && raw.padLength >= 3 && raw.padLength <= 8
          ? Math.floor(raw.padLength)
          : fallback.padLength,
      includeYear: typeof raw.includeYear === 'boolean' ? raw.includeYear : fallback.includeYear,
    };
  }

  private async nextSequenceNumber(tx: Prisma.TransactionClient, scope: string): Promise<number> {
    const rows = await tx.$queryRaw<Array<{ current_value: number }>>`
      INSERT INTO "sequence_counters" ("id", "scope", "current_value", "updated_at")
      VALUES (${randomUUID()}::uuid, ${scope}, 1, NOW())
      ON CONFLICT ("scope")
      DO UPDATE SET "current_value" = "sequence_counters"."current_value" + 1, "updated_at" = NOW()
      RETURNING "current_value"
    `;
    const nextValue = rows[0]?.current_value;
    if (!nextValue) {
      throw new Error(`Failed to allocate sequence number for scope ${scope}`);
    }
    return nextValue;
  }

  /** Generates a concurrency-safe sequential Student ID inside an active transaction. */
  async generateStudentCode(tx: Prisma.TransactionClient, admissionYear: number): Promise<string> {
    const fmt = await this.readFormat(tx, 'academic.studentIdFormat', DEFAULT_STUDENT_FORMAT);
    const scope = fmt.includeYear ? `STUDENT:${String(admissionYear)}` : 'STUDENT:GLOBAL';
    const seq = await this.nextSequenceNumber(tx, scope);
    const padded = String(seq).padStart(fmt.padLength, '0');
    return fmt.includeYear
      ? `${fmt.prefix}-${String(admissionYear)}-${padded}`
      : `${fmt.prefix}-${padded}`;
  }

  /** Generates a concurrency-safe sequential Teacher ID inside an active transaction. */
  async generateTeacherCode(tx: Prisma.TransactionClient, year: number): Promise<string> {
    const fmt = await this.readFormat(tx, 'academic.teacherIdFormat', DEFAULT_TEACHER_FORMAT);
    const scope = fmt.includeYear ? `TEACHER:${String(year)}` : 'TEACHER:GLOBAL';
    const seq = await this.nextSequenceNumber(tx, scope);
    const padded = String(seq).padStart(fmt.padLength, '0');
    return fmt.includeYear ? `${fmt.prefix}-${String(year)}-${padded}` : `${fmt.prefix}-${padded}`;
  }

  /** Generates a concurrency-safe sequential Certificate Number inside an active transaction. */
  async generateCertificateNumber(tx: Prisma.TransactionClient, year: number): Promise<string> {
    const seq = await this.nextSequenceNumber(tx, `CERTIFICATE:${String(year)}`);
    const padded = String(seq).padStart(4, '0');
    return `CERT-${String(year)}-${padded}`;
  }
}
