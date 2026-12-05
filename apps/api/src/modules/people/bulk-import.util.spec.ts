import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { Readable } from 'node:stream';

import {
  importStudentRowSchema,
  parseStudentImportFile,
  STUDENT_IMPORT_TEMPLATE_HEADERS,
} from './bulk-import.util';

function makeMockMulterFile(originalname: string, buffer: Buffer): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname,
    mimetype: originalname.endsWith('.xlsx')
      ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      : 'text/csv',
    size: buffer.length,
    buffer,
    stream: undefined as unknown as Readable,
    destination: '',
    filename: originalname,
    path: '',
  } as Express.Multer.File;
}

describe('bulk-import.util', () => {
  it('parses valid UTF-8 CSV rows including Amharic names and validates with Zod schema', async () => {
    const csv = [
      STUDENT_IMPORT_TEMPLATE_HEADERS.join(','),
      'Dawit,Bekele,Tadesse,ዳዊት,በቀለ,ታደሰ,MALE,+251911223344,,2026-09-12,DIP-THEO,LVL-1,GRP-A,2026',
      '"Abebe, Jr.",,"Worku",አበበ,,ወርቁ,female,,abebe@example.org,2026-09-15,,,,',
    ].join('\n');

    const rows = await parseStudentImportFile(
      makeMockMulterFile('students.csv', Buffer.from(csv, 'utf8')),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.rowNumber).toBe(2);

    const parsed1 = importStudentRowSchema.safeParse(rows[0]?.raw);
    expect(parsed1.success).toBe(true);
    if (parsed1.success) {
      expect(parsed1.data.firstNameAm).toBe('ዳዊት');
      expect(parsed1.data.gender).toBe('MALE');
    }

    const parsed2 = importStudentRowSchema.safeParse(rows[1]?.raw);
    expect(parsed2.success).toBe(true);
    if (parsed2.success) {
      expect(parsed2.data.firstNameEn).toBe('Abebe, Jr.');
      expect(parsed2.data.gender).toBe('FEMALE');
    }
  });

  it('parses valid Excel (.xlsx) workbooks built with ExcelJS', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Students');
    sheet.addRow([...STUDENT_IMPORT_TEMPLATE_HEADERS]);
    sheet.addRow([
      'Hanna',
      '',
      'Tesfaye',
      'ሃና',
      '',
      'ተስፋዬ',
      'FEMALE',
      '+251922334455',
      'hanna@example.org',
      new Date('2026-09-10T00:00:00.000Z'),
      'DIP-THEO',
      'LVL-1',
      '',
      '2026',
    ]);

    const rawBytes = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.from(rawBytes);

    const rows = await parseStudentImportFile(makeMockMulterFile('students.xlsx', buffer));
    expect(rows).toHaveLength(1);
    const parsed = importStudentRowSchema.safeParse(rows[0]?.raw);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.admissionDate).toBe('2026-09-10');
      expect(parsed.data.firstNameAm).toBe('ሃና');
    }
  });

  it('rejects .xlsx files without valid ZIP magic bytes', async () => {
    const fakeXlsx = Buffer.from('NOT_A_REAL_EXCEL_FILE', 'utf8');
    await expect(
      parseStudentImportFile(makeMockMulterFile('spoofed.xlsx', fakeXlsx)),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects unsupported file extensions and empty files', async () => {
    await expect(
      parseStudentImportFile(makeMockMulterFile('notes.txt', Buffer.from('hello', 'utf8'))),
    ).rejects.toThrow(BadRequestException);

    await expect(
      parseStudentImportFile(makeMockMulterFile('empty.csv', Buffer.alloc(0))),
    ).rejects.toThrow(BadRequestException);
  });

  it('fails schema validation when both phone and email are missing', () => {
    const invalid = importStudentRowSchema.safeParse({
      firstNameEn: 'Yonas',
      lastNameEn: 'Girma',
      firstNameAm: 'ዮናስ',
      lastNameAm: 'ግርማ',
      gender: 'MALE',
      phone: '',
      email: '',
      admissionDate: '2026-09-12',
    });
    expect(invalid.success).toBe(false);
  });
});
