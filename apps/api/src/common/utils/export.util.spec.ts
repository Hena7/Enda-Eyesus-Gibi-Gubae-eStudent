import type { ReportResponseDto } from '@estudent/contracts';
import ExcelJS from 'exceljs';

import {
  buildCsvReportBuffer,
  buildXlsxReportBuffer,
  neutralizeSpreadsheetValue,
} from './export.util';

describe('Spreadsheet Export & Formula Injection Defense', () => {
  it('neutralizes leading formula triggers (=, +, -, @, tab, CR) even with leading spaces', () => {
    expect(neutralizeSpreadsheetValue('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(neutralizeSpreadsheetValue('+123456')).toBe("'+123456");
    expect(neutralizeSpreadsheetValue('-42')).toBe("'-42");
    expect(neutralizeSpreadsheetValue('@IMPORTXML')).toBe("'@IMPORTXML");
    expect(neutralizeSpreadsheetValue('\tcmd')).toBe("'\tcmd");
    expect(neutralizeSpreadsheetValue('\rcmd')).toBe("'\rcmd");
    expect(neutralizeSpreadsheetValue('  =1+1')).toBe("'  =1+1");
    expect(neutralizeSpreadsheetValue('Normal Name')).toBe('Normal Name');
    expect(neutralizeSpreadsheetValue(null)).toBe('');
  });

  it('builds UTF-8 BOM CSV and safe Excel XLSX buffers without executing formulas', async () => {
    const sampleReport: ReportResponseDto = {
      type: 'students',
      titleEn: 'Students Test Report',
      titleAm: 'የተማሪዎች ሪፖርት',
      generatedAt: '2026-12-06T08:00:00Z',
      columns: [
        { key: 'studentCode', labelEn: 'Student ID', labelAm: 'የተማሪ መለያ' },
        { key: 'fullName', labelEn: 'Full Name', labelAm: 'ሙሉ ስም' },
      ],
      rows: [
        { studentCode: 'EEGG-2026-0001', fullName: '=HYPERLINK("http://evil","Click")' },
        { studentCode: 'EEGG-2026-0002', fullName: 'ሐና ግርማ' },
      ],
      total: 2,
    };

    const csvBuf = buildCsvReportBuffer(sampleReport, 'am');
    const csvText = csvBuf.toString('utf8');
    expect(csvText.startsWith('\uFEFF')).toBe(true);
    expect(csvText).toContain('"\'=HYPERLINK(""http://evil"",""Click"")"');
    expect(csvText).toContain('"ሐና ግርማ"');

    const xlsxBuf = await buildXlsxReportBuffer(sampleReport, 'en');
    expect(xlsxBuf.subarray(0, 2).toString('utf8')).toBe('PK');

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxBuf as unknown as ArrayBuffer);
    const sheet = wb.worksheets[0];
    expect(sheet?.getRow(2).getCell(2).value).toBe('\'=HYPERLINK("http://evil","Click")');
  });
});
