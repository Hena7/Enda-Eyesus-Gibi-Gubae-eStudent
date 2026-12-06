'use client';

import type {
  PaginatedResponse,
  StudentEnrolledCourseDto,
  StudentProfileDetailDto,
} from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, User } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { Card } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';

export function StudentProfileView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';

  const profileQuery = useQuery({
    queryKey: ['student', 'me', 'profile'],
    queryFn: () => apiRequest<StudentProfileDetailDto>('/me/profile'),
  });

  const p = profileQuery.data;

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
        <User className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
        {ts('profileTitle')}
      </h1>

      {profileQuery.isLoading ? (
        <Card>
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        </Card>
      ) : !p ? (
        <Card>
          <p className="text-sm text-[#59564F]">{tc('empty')}</p>
        </Card>
      ) : (
        <Card className="space-y-4 border-t-4 border-t-[#702C36]">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
            <div>
              <span className="text-xs text-[#59564F]">{ts('studentIdLabel')}</span>
              <p className="font-mono font-semibold text-[#702C36]">{p.studentCode}</p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">Full Name (English)</span>
              <p className="font-medium text-[#242424]">
                {[p.firstNameEn, p.middleNameEn, p.lastNameEn].filter(Boolean).join(' ')}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">ሙሉ ስም (አማርኛ)</span>
              <p className="font-medium text-[#242424]">
                {[p.firstNameAm, p.middleNameAm, p.lastNameAm].filter(Boolean).join(' ')}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('genderLabel')}</span>
              <p className="text-[#242424]">{p.gender}</p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('admissionDateLabel')}</span>
              <p className="font-mono text-[#242424]">
                {new Date(p.admissionDate).toLocaleDateString()}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('statusLabel')}</span>
              <p>
                <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-900">
                  {p.enrollmentStatus}
                </span>
              </p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('programLabel')}</span>
              <p className="text-[#242424]">
                {p.currentProgram
                  ? isAm
                    ? p.currentProgram.nameAm
                    : p.currentProgram.nameEn
                  : '—'}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('levelLabel')}</span>
              <p className="text-[#242424]">
                {p.currentAcademicLevel
                  ? isAm
                    ? p.currentAcademicLevel.nameAm
                    : p.currentAcademicLevel.nameEn
                  : '—'}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('classGroupLabel')}</span>
              <p className="text-[#242424]">
                {p.currentClassGroup
                  ? isAm
                    ? p.currentClassGroup.nameAm
                    : p.currentClassGroup.nameEn
                  : '—'}
              </p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('phoneLabel')}</span>
              <p className="font-mono text-[#242424]">{p.phone ?? '—'}</p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('emailLabel')}</span>
              <p className="text-[#242424]">{p.email ?? '—'}</p>
            </div>
            <div>
              <span className="text-xs text-[#59564F]">{ts('emergencyContactLabel')}</span>
              <p className="text-[#242424]">
                {p.emergencyContactName
                  ? `${p.emergencyContactName}${p.emergencyContactPhone ? ` (${p.emergencyContactPhone})` : ''}`
                  : '—'}
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

export function StudentCoursesView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';

  const coursesQuery = useQuery({
    queryKey: ['student', 'me', 'courses'],
    queryFn: () => apiRequest<PaginatedResponse<StudentEnrolledCourseDto>>('/me/courses?limit=50'),
  });

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
        <BookOpen className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
        {ts('coursesTitle')}
      </h1>

      <Card className="space-y-4">
        {coursesQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !coursesQuery.data?.data.length ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{ts('emptyCourses')}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {coursesQuery.data.data.map((course) => {
              const instructors = isAm ? course.teacherNamesAm : course.teacherNamesEn;
              return (
                <div
                  key={course.enrollmentId}
                  className="space-y-2 rounded-xl border border-[#E5DFD3] bg-[#FBF9F4] p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#702C36]">
                        {course.courseCode} · Sec {course.sectionCode}
                      </p>
                      <h2 className="text-base font-semibold text-[#242424]">
                        {isAm ? course.courseTitleAm : course.courseTitleEn}
                      </h2>
                    </div>
                    <span className="rounded-full border border-[#E5DFD3] bg-white px-2.5 py-0.5 text-xs font-medium">
                      {course.status}
                    </span>
                  </div>

                  <p className="text-xs text-[#59564F]">
                    {course.academicYearNameEn
                      ? `${isAm ? course.academicYearNameAm : course.academicYearNameEn} · `
                      : ''}
                    {isAm ? course.semesterNameAm : course.semesterNameEn}
                    {course.classGroupNameEn
                      ? ` · ${isAm ? course.classGroupNameAm : course.classGroupNameEn}`
                      : ''}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#59564F]">
                    <span>
                      {ts('instructorsLabel')}:{' '}
                      <strong className="font-medium text-[#242424]">
                        {instructors && instructors.length > 0 ? instructors.join(', ') : '—'}
                      </strong>
                    </span>
                    {course.creditHours ? (
                      <span className="font-mono">
                        {course.creditHours} {ts('creditsLabel')}
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
