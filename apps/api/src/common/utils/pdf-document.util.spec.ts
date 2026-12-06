import type { ReportResponseDto, StudentTranscriptResponseDto } from '@estudent/contracts';

import {
  interpolateCertificateBody,
  renderCertificatePdfBuffer,
  renderReportPdfBuffer,
  renderTranscriptPdfBuffer,
  splitMixedScriptRuns,
} from './pdf-document.util';

describe('Bilingual AM/EN PDF Rendering & Ethiopic Font Embedding', () => {
  it('splits mixed Ethiopic and Latin runs without losing characters', () => {
    const runs = splitMixedScriptRuns('እንዳ ኢየሱስ ግቢ ጉባኤ eStudent — Year 1');
    expect(runs.length).toBeGreaterThanOrEqual(2);
    expect(runs.some((r) => r.isEthiopic && r.text.includes('እንዳ'))).toBe(true);
    expect(runs.some((r) => !r.isEthiopic && r.text.includes('eStudent'))).toBe(true);
    expect(runs.map((r) => r.text).join('')).toBe('እንዳ ኢየሱስ ግቢ ጉባኤ eStudent — Year 1');
  });

  it('embeds NotoSansEthiopic & NotoSans TrueType fonts inside Transcript and Certificate PDFs', async () => {
    const transcript: StudentTranscriptResponseDto = {
      institutionNameEn: 'Enda Eyesus Gibi Gubae eStudent',
      institutionNameAm: 'እንዳ ኢየሱስ ግቢ ጉባኤ eStudent',
      generatedAt: '2026-12-06T09:00:00Z',
      student: {
        studentCode: 'EEGG-2026-0001',
        fullNameEn: 'Hanna Girma',
        fullNameAm: 'ሐና ግርማ',
        programNameEn: 'Regular Spiritual Curriculum',
        programNameAm: 'መደበኛ ሥርዓተ ትምህርት',
        levelNameEn: 'Year 1',
        levelNameAm: '፩ኛ ዓመት',
        admissionDate: '2026-09-14T00:00:00Z',
        enrollmentStatus: 'ACTIVE',
      },
      terms: [
        {
          academicYearCode: 'AY-2026',
          academicYearNameEn: '2026 Academic Year',
          academicYearNameAm: '2019 ዓ.ም.',
          semesterCode: 'SEM-1',
          semesterNameEn: 'First Semester',
          semesterNameAm: 'አንደኛ መንፈቀ ዓመት',
          courses: [
            {
              courseResultId: 'cr-1',
              courseCode: 'DOCT-101',
              courseTitleEn: 'Doctrine I',
              courseTitleAm: 'ትምህርተ ሃይማኖት ፩',
              creditHours: '3.00',
              sectionCode: 'A',
              finalNumericScore: '91.50',
              letterGrade: 'A',
              gradePoints: '4.00',
              isPassed: true,
              publishedAt: '2026-12-05T00:00:00Z',
              revisionNumber: 1,
            },
          ],
          termAverageScore: '91.50',
          termGpa: '4.00',
        },
      ],
      totalPublishedCourses: 1,
      passedCoursesCount: 1,
      cumulativeAverageScore: '91.50',
      cumulativeGpa: '4.00',
    };

    const transcriptPdf = await renderTranscriptPdfBuffer(transcript);
    expect(transcriptPdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    const transcriptLatin1 = transcriptPdf.toString('latin1');
    expect(transcriptLatin1).toContain('NotoSansEthiopic');
    expect(transcriptLatin1).toContain('NotoSans');

    const certPdf = await renderCertificatePdfBuffer({
      certificateNumber: 'CERT-2026-0001',
      verificationToken: 'abc123def456',
      status: 'ISSUED',
      issueDate: '2026-12-06',
      revokedReason: null,
      studentCode: 'EEGG-2026-0001',
      studentNameEn: 'Hanna Girma',
      studentNameAm: 'ሐና ግርማ',
      headerTextEn: 'Certificate of Completion',
      headerTextAm: 'የትምህርት ማጠናቀቂያ ምስክር ወረቀት',
      bodyTextEn: 'Awarded to {{studentNameEn}} for {{courseTitleEn}}.',
      bodyTextAm: '{{studentNameAm}} {{courseTitleAm}} በስኬት አጠናቀዋል።',
      signatoryTitleEn: 'Coordinator',
      signatoryTitleAm: 'ኃላፊ',
      programNameEn: 'Regular',
      programNameAm: 'መደበኛ',
      levelNameEn: 'Year 1',
      levelNameAm: '፩ኛ ዓመት',
      courseTitleEn: 'Doctrine I',
      courseTitleAm: 'ትምህርተ ሃይማኖት ፩',
    });

    expect(certPdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(certPdf.toString('latin1')).toContain('NotoSansEthiopic');
    expect(
      interpolateCertificateBody('Hello {{studentNameEn}}!', {
        certificateNumber: '1',
        verificationToken: 't',
        status: 'ISSUED',
        issueDate: '2026',
        revokedReason: null,
        studentCode: 'S1',
        studentNameEn: 'Hanna',
        studentNameAm: 'ሐና',
        headerTextEn: '',
        headerTextAm: '',
        bodyTextEn: '',
        bodyTextAm: '',
        signatoryTitleEn: '',
        signatoryTitleAm: '',
        programNameEn: null,
        programNameAm: null,
        levelNameEn: null,
        levelNameAm: null,
        courseTitleEn: null,
        courseTitleAm: null,
      }),
    ).toBe('Hello Hanna!');

    const reportPdf = await renderReportPdfBuffer(
      {
        type: 'students',
        titleEn: 'Students Report',
        titleAm: 'የተማሪዎች ሪፖርት',
        generatedAt: '2026-12-06T09:00:00Z',
        columns: [{ key: 'name', labelEn: 'Name', labelAm: 'ስም' }],
        rows: [{ name: 'ሐና ግርማ (Hanna)' }],
        total: 1,
      } satisfies ReportResponseDto,
      'am',
    );
    expect(reportPdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(reportPdf.toString('latin1')).toContain('NotoSansEthiopic');
  });
});
