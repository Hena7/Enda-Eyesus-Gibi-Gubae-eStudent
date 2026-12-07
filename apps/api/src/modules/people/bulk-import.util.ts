import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { z } from 'zod';

export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 1500;

export const STUDENT_IMPORT_TEMPLATE_HEADERS = [
  'firstNameEn',
  'middleNameEn',
  'lastNameEn',
  'firstNameAm',
  'middleNameAm',
  'lastNameAm',
  'gender',
  'phone',
  'email',
  'admissionDate',
  'programCode',
  'academicLevelCode',
  'classGroupCode',
  'academicYearCode',
  'serviceDepartment',
  'universityDepartment',
  'studyYear',
  'dormBlock',
  'dormRoom',
] as const;

export const importStudentRowSchema = z
  .object({
    firstNameEn: z.string().trim().min(1, 'firstNameEn is required').max(80),
    middleNameEn: z.string().trim().max(80).optional().default(''),
    lastNameEn: z.string().trim().min(1, 'lastNameEn is required').max(80),
    firstNameAm: z.string().trim().min(1, 'firstNameAm is required').max(80),
    middleNameAm: z.string().trim().max(80).optional().default(''),
    lastNameAm: z.string().trim().min(1, 'lastNameAm is required').max(80),
    gender: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .pipe(z.enum(['MALE', 'FEMALE'])),
    phone: z.string().trim().max(32).optional().default(''),
    email: z
      .string()
      .trim()
      .email('Invalid email')
      .max(255)
      .optional()
      .or(z.literal(''))
      .default(''),
    admissionDate: z
      .string()
      .trim()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid admissionDate (use YYYY-MM-DD)'),
    programCode: z.string().trim().max(30).optional().default(''),
    academicLevelCode: z.string().trim().max(30).optional().default(''),
    classGroupCode: z.string().trim().max(40).optional().default(''),
    academicYearCode: z.string().trim().max(30).optional().default(''),
    serviceDepartment: z.string().trim().max(120).optional().default(''),
    universityDepartment: z.string().trim().max(150).optional().default(''),
    studyYear: z.string().trim().max(60).optional().default(''),
    dormBlock: z.string().trim().max(40).optional().default(''),
    dormRoom: z.string().trim().max(40).optional().default(''),
  })
  .refine((row) => Boolean(row.phone || row.email), {
    message: 'Either phone or email is required for student account activation',
  });

export type ParsedStudentImportRow = z.infer<typeof importStudentRowSchema>;

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line.charAt(i);
    if (inQuotes) {
      if (ch === '"' && line.charAt(i + 1) === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function parseCsvBuffer(buffer: Buffer): Array<{ rowNumber: number; raw: Record<string, string> }> {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, '');
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    throw new BadRequestException(
      'CSV file must contain a header row and at least one student row.',
    );
  }
  if (lines.length - 1 > MAX_IMPORT_ROWS) {
    throw new BadRequestException(`Maximum ${String(MAX_IMPORT_ROWS)} student rows per import.`);
  }

  const headerLine = lines[0];
  if (!headerLine) {
    throw new BadRequestException('Missing CSV header row.');
  }
  const headers = parseCsvLine(headerLine);
  const rows: Array<{ rowNumber: number; raw: Record<string, string> }> = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const values = parseCsvLine(line);
    const raw: Record<string, string> = {};
    headers.forEach((header, idx) => {
      raw[header] = values[idx] ?? '';
    });
    rows.push({ rowNumber: i + 1, raw });
  }
  return rows;
}

function cellValueToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text.trim();
    if ('result' in value && value.result !== undefined) {
      return typeof value.result === 'string' || typeof value.result === 'number'
        ? String(value.result).trim()
        : '';
    }
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim();
  }
  return '';
}

async function parseXlsxBuffer(
  buffer: Buffer,
): Promise<Array<{ rowNumber: number; raw: Record<string, string> }>> {
  const workbook = new ExcelJS.Workbook();
  const arrayBuffer = Uint8Array.from(buffer).buffer;
  await workbook.xlsx.load(arrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) {
    throw new BadRequestException(
      'Excel worksheet must contain a header row and at least one student row.',
    );
  }
  if (sheet.rowCount - 1 > MAX_IMPORT_ROWS) {
    throw new BadRequestException(`Maximum ${String(MAX_IMPORT_ROWS)} student rows per import.`);
  }

  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = cellValueToString(cell.value);
  });

  const rows: Array<{ rowNumber: number; raw: Record<string, string> }> = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    const raw: Record<string, string> = {};
    let hasAnyValue = false;

    for (let col = 1; col < headers.length; col++) {
      const header = headers[col];
      if (!header) continue;
      const val = cellValueToString(row.getCell(col).value);
      if (val.length > 0) hasAnyValue = true;
      raw[header] = val;
    }

    if (hasAnyValue) {
      rows.push({ rowNumber, raw });
    }
  }
  return rows;
}

/** Validates magic bytes/extension and extracts normalized row objects from CSV or XLSX. */
export async function parseStudentImportFile(
  file: Express.Multer.File,
): Promise<Array<{ rowNumber: number; raw: Record<string, string> }>> {
  if (file.size === 0 || file.size > MAX_IMPORT_FILE_BYTES) {
    throw new BadRequestException('Import file must be non-empty and under 2 MB.');
  }

  const lowerName = file.originalname.toLowerCase();
  const isZipMagic =
    file.buffer.length >= 4 &&
    file.buffer[0] === 0x50 &&
    file.buffer[1] === 0x4b &&
    file.buffer[2] === 0x03 &&
    file.buffer[3] === 0x04;

  if (lowerName.endsWith('.xlsx')) {
    if (!isZipMagic) {
      throw new BadRequestException(
        'Uploaded .xlsx file does not match valid Excel ZIP signature.',
      );
    }
    return parseXlsxBuffer(file.buffer);
  }

  if (lowerName.endsWith('.csv')) {
    return parseCsvBuffer(file.buffer);
  }

  throw new BadRequestException('Unsupported file format. Upload a .csv or .xlsx file.');
}
