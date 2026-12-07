import type { ReportResponseDto, StudentTranscriptResponseDto } from '@estudent/contracts';
import { existsSync } from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

const ETHIOPIC_BLOCK_RE = /([\u1200-\u137F\u1380-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]+)/g;
const IS_ETHIOPIC_RE = /^[\u1200-\u137F\u1380-\u139F\u2D80-\u2DDF\uAB00-\uAB2F]+$/;

export interface CertificatePdfInput {
  certificateNumber: string;
  verificationToken: string;
  status: 'ISSUED' | 'REVOKED';
  issueDate: string;
  revokedReason: string | null;
  studentCode: string;
  studentNameEn: string;
  studentNameAm: string;
  headerTextEn: string;
  headerTextAm: string;
  bodyTextEn: string;
  bodyTextAm: string;
  signatoryTitleEn: string;
  signatoryTitleAm: string;
  programNameEn: string | null;
  programNameAm: string | null;
  levelNameEn: string | null;
  levelNameAm: string | null;
  courseTitleEn: string | null;
  courseTitleAm: string | null;
}

interface FontPaths {
  latinRegular: string;
  latinBold: string;
  ethiopicRegular: string;
  ethiopicBold: string;
}

function findFontFile(filename: string): string {
  const candidates = [
    path.resolve(__dirname, '../../../assets/fonts', filename),
    path.resolve(__dirname, '../../../../assets/fonts', filename),
    path.resolve(process.cwd(), 'assets/fonts', filename),
    path.resolve(process.cwd(), 'apps/api/assets/fonts', filename),
    path.resolve('/usr/share/fonts/noto', filename),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error(`Required PDF font asset not found: ${filename}`);
}

export function resolvePdfFonts(): FontPaths {
  return {
    latinRegular: findFontFile('NotoSans-Regular.ttf'),
    latinBold: findFontFile('NotoSans-Bold.ttf'),
    ethiopicRegular: findFontFile('NotoSansEthiopic-Regular.ttf'),
    ethiopicBold: findFontFile('NotoSansEthiopic-Bold.ttf'),
  };
}

function findLogoFile(): string | null {
  const candidates = [
    path.resolve(__dirname, '../../../assets/images/logo.jpg'),
    path.resolve(__dirname, '../../../../assets/images/logo.jpg'),
    path.resolve(process.cwd(), 'assets/images/logo.jpg'),
    path.resolve(process.cwd(), 'apps/api/assets/images/logo.jpg'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function splitMixedScriptRuns(text: string): Array<{ text: string; isEthiopic: boolean }> {
  if (!text) return [{ text: '', isEthiopic: false }];
  const parts = text.split(ETHIOPIC_BLOCK_RE).filter((p) => p.length > 0);
  if (parts.length === 0) return [{ text, isEthiopic: false }];
  return parts.map((part) => ({
    text: part,
    isEthiopic: IS_ETHIOPIC_RE.test(part),
  }));
}

function registerFonts(doc: PDFKit.PDFDocument, fonts: FontPaths): void {
  doc.registerFont('LatinRegular', fonts.latinRegular);
  doc.registerFont('LatinBold', fonts.latinBold);
  doc.registerFont('EthiopicRegular', fonts.ethiopicRegular);
  doc.registerFont('EthiopicBold', fonts.ethiopicBold);
}

function writeBilingualLine(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number | undefined,
  y: number | undefined,
  options: PDFKit.Mixins.TextOptions & { bold?: boolean; fontSize?: number; color?: string } = {},
): void {
  const { bold = false, fontSize = 10, color = '#242424', ...textOpts } = options;
  const runs = splitMixedScriptRuns(text);
  doc.fontSize(fontSize).fillColor(color);

  if (x !== undefined && y !== undefined) {
    doc.x = x;
    doc.y = y;
  } else if (x !== undefined) {
    doc.x = x;
  }

  for (let i = 0; i < runs.length; i++) {
    const run = runs[i];
    if (!run) continue;
    const isLast = i === runs.length - 1;
    const fontName = run.isEthiopic
      ? bold
        ? 'EthiopicBold'
        : 'EthiopicRegular'
      : bold
        ? 'LatinBold'
        : 'LatinRegular';
    doc.font(fontName);
    doc.text(run.text, {
      ...textOpts,
      continued: !isLast,
    });
  }
}

function createPdfCollector(doc: PDFKit.PDFDocument): () => Promise<Buffer> {
  const chunks: Buffer[] = [];
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => {
      chunks.push(chunk);
    });
    doc.on('end', () => {
      resolve(Buffer.concat(chunks));
    });
    doc.on('error', (err: Error) => {
      reject(err);
    });
  });

  return () => {
    doc.end();
    return done;
  };
}

export async function renderTranscriptPdfBuffer(
  transcript: StudentTranscriptResponseDto,
): Promise<Buffer> {
  const fonts = resolvePdfFonts();
  const doc = new PDFDocument({ size: 'A4', margin: 44 });
  registerFonts(doc, fonts);
  const finishPdf = createPdfCollector(doc);

  // Header band
  doc.rect(44, 40, 507, 4).fill('#702C36');
  const logoPath = findLogoFile();
  if (logoPath) {
    doc.image(logoPath, 508, 48, { fit: [42, 42] });
  }
  writeBilingualLine(doc, 'እንዳ ኢየሱስ ግቢ ጉባኤ eStudent — Official Academic Transcript', 44, 54, {
    bold: true,
    fontSize: 13,
    color: '#702C36',
  });
  writeBilingualLine(doc, 'Official የትምህርት ውጤት መዝገብ', 44, undefined, {
    bold: false,
    fontSize: 10,
    color: '#59564F',
  });

  doc.moveDown(0.7);
  doc.rect(44, doc.y, 507, 1).fill('#E5DFD3');
  doc.moveDown(0.6);

  // Student Metadata Block
  writeBilingualLine(
    doc,
    `Student: ${transcript.student.fullNameEn} (${transcript.student.fullNameAm})`,
    44,
    undefined,
    { bold: true, fontSize: 10 },
  );
  writeBilingualLine(
    doc,
    `Student ID: ${transcript.student.studentCode}   |   Status: ${transcript.student.enrollmentStatus}`,
    44,
    undefined,
    { fontSize: 9, color: '#59564F' },
  );
  if (transcript.student.programNameEn) {
    writeBilingualLine(
      doc,
      `Program: ${transcript.student.programNameEn} (${transcript.student.programNameAm ?? ''})   |   Level: ${transcript.student.levelNameEn ?? '—'}`,
      44,
      undefined,
      { fontSize: 9, color: '#59564F' },
    );
  }
  doc.moveDown(0.8);

  if (transcript.terms.length === 0) {
    writeBilingualLine(doc, 'No officially published course results recorded yet.', 44, undefined, {
      fontSize: 10,
      color: '#59564F',
    });
  } else {
    for (const term of transcript.terms) {
      if (doc.y > 700) doc.addPage();
      writeBilingualLine(
        doc,
        `${term.academicYearNameEn} · ${term.semesterNameEn} (${term.semesterNameAm}) — Term Avg: ${term.termAverageScore}%${term.termGpa ? ` · GPA ${term.termGpa}` : ''}`,
        44,
        undefined,
        { bold: true, fontSize: 10, color: '#702C36' },
      );
      doc.moveDown(0.3);

      for (const course of term.courses) {
        if (doc.y > 740) doc.addPage();
        writeBilingualLine(
          doc,
          `• ${course.courseCode} — ${course.courseTitleEn} (${course.courseTitleAm})   |   Score: ${course.finalNumericScore}%   Grade: ${course.letterGrade}${course.gradePoints ? ` (${course.gradePoints})` : ''}   [${course.isPassed ? 'PASS' : 'FAIL'}]`,
          52,
          undefined,
          { fontSize: 9 },
        );
      }
      doc.moveDown(0.6);
    }
  }

  doc.moveDown(0.5);
  doc.rect(44, doc.y, 507, 1).fill('#E5DFD3');
  doc.moveDown(0.5);
  writeBilingualLine(
    doc,
    `Cumulative Published Courses: ${String(transcript.totalPublishedCourses)}   |   Passed: ${String(transcript.passedCoursesCount)}   |   Average: ${transcript.cumulativeAverageScore ?? '—'}%${transcript.cumulativeGpa ? `   |   Cumulative GPA: ${transcript.cumulativeGpa}` : ''}`,
    44,
    undefined,
    { bold: true, fontSize: 10, color: '#242424' },
  );
  doc.moveDown(0.4);
  writeBilingualLine(
    doc,
    `Generated: ${new Date(transcript.generatedAt).toISOString()} · Verified Official Record`,
    44,
    undefined,
    { fontSize: 8, color: '#59564F' },
  );

  return finishPdf();
}

export function interpolateCertificateBody(template: string, input: CertificatePdfInput): string {
  return template
    .replaceAll('{{studentNameEn}}', input.studentNameEn)
    .replaceAll('{{studentNameAm}}', input.studentNameAm)
    .replaceAll('{{studentCode}}', input.studentCode)
    .replaceAll('{{programNameEn}}', input.programNameEn ?? '')
    .replaceAll('{{programNameAm}}', input.programNameAm ?? '')
    .replaceAll('{{levelNameEn}}', input.levelNameEn ?? '')
    .replaceAll('{{levelNameAm}}', input.levelNameAm ?? '')
    .replaceAll('{{courseTitleEn}}', input.courseTitleEn ?? '')
    .replaceAll('{{courseTitleAm}}', input.courseTitleAm ?? '')
    .replaceAll('{{issueDate}}', input.issueDate);
}

export async function renderCertificatePdfBuffer(input: CertificatePdfInput): Promise<Buffer> {
  const fonts = resolvePdfFonts();
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 48 });
  registerFonts(doc, fonts);
  const finishPdf = createPdfCollector(doc);

  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;

  // Double border frame (#702C36 outer, #B08D48 inner)
  doc
    .rect(24, 24, pageWidth - 48, pageHeight - 48)
    .lineWidth(3)
    .stroke('#702C36');
  doc
    .rect(32, 32, pageWidth - 64, pageHeight - 64)
    .lineWidth(1)
    .stroke('#B08D48');

  const logoPath = findLogoFile();
  if (logoPath) {
    doc.image(logoPath, 56, 48, { fit: [54, 54] });
  }

  writeBilingualLine(doc, 'እንዳ ኢየሱስ ግቢ ጉባኤ eStudent', 60, 62, {
    bold: true,
    fontSize: 16,
    color: '#702C36',
    align: 'center',
    width: pageWidth - 120,
  });

  writeBilingualLine(doc, input.headerTextAm, 60, 98, {
    bold: true,
    fontSize: 20,
    color: '#242424',
    align: 'center',
    width: pageWidth - 120,
  });

  writeBilingualLine(doc, input.headerTextEn, 60, 130, {
    bold: true,
    fontSize: 16,
    color: '#B08D48',
    align: 'center',
    width: pageWidth - 120,
  });

  writeBilingualLine(doc, `${input.studentNameAm}  —  ${input.studentNameEn}`, 60, 185, {
    bold: true,
    fontSize: 18,
    color: '#702C36',
    align: 'center',
    width: pageWidth - 120,
  });

  const bodyAm = interpolateCertificateBody(input.bodyTextAm, input);
  const bodyEn = interpolateCertificateBody(input.bodyTextEn, input);

  writeBilingualLine(doc, bodyAm, 80, 235, {
    fontSize: 12,
    color: '#242424',
    align: 'center',
    width: pageWidth - 160,
  });

  writeBilingualLine(doc, bodyEn, 80, 275, {
    fontSize: 11,
    color: '#59564F',
    align: 'center',
    width: pageWidth - 160,
  });

  if (input.status === 'REVOKED') {
    writeBilingualLine(
      doc,
      `REVOKED (${input.revokedReason ?? 'Administrative Revocation'})`,
      60,
      340,
      {
        bold: true,
        fontSize: 18,
        color: '#B91C1C',
        align: 'center',
        width: pageWidth - 120,
      },
    );
  }

  writeBilingualLine(
    doc,
    `${input.signatoryTitleAm} / ${input.signatoryTitleEn}`,
    80,
    pageHeight - 125,
    { bold: true, fontSize: 10, color: '#242424' },
  );

  writeBilingualLine(
    doc,
    `Certificate #: ${input.certificateNumber}   |   Issue Date: ${input.issueDate}   |   Verify Token: ${input.verificationToken}`,
    80,
    pageHeight - 85,
    { fontSize: 8.5, color: '#59564F' },
  );

  return finishPdf();
}

export async function renderReportPdfBuffer(
  report: ReportResponseDto,
  locale: 'en' | 'am' = 'en',
): Promise<Buffer> {
  const fonts = resolvePdfFonts();
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
  registerFonts(doc, fonts);
  const finishPdf = createPdfCollector(doc);

  const title = locale === 'am' ? report.titleAm : report.titleEn;
  writeBilingualLine(doc, `እንዳ ኢየሱስ ግቢ ጉባኤ eStudent — ${title}`, 36, 36, {
    bold: true,
    fontSize: 13,
    color: '#702C36',
  });
  writeBilingualLine(
    doc,
    `Generated: ${report.generatedAt}   |   Total Records: ${String(report.total)}`,
    36,
    undefined,
    { fontSize: 8.5, color: '#59564F' },
  );
  doc.moveDown(0.6);

  const headerLine = report.columns
    .map((c) => (locale === 'am' ? c.labelAm : c.labelEn))
    .join('  |  ');
  writeBilingualLine(doc, headerLine, 36, undefined, {
    bold: true,
    fontSize: 8.5,
    color: '#242424',
  });
  doc.moveDown(0.3);

  for (const row of report.rows.slice(0, 400)) {
    if (doc.y > 530) doc.addPage();
    const rowText = report.columns
      .map((c) => {
        const val = row[c.key];
        return val === null || val === undefined ? '—' : String(val);
      })
      .join('  |  ');
    writeBilingualLine(doc, rowText, 36, undefined, { fontSize: 8, color: '#242424' });
  }

  return finishPdf();
}
