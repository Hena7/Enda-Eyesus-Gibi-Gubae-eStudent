'use client';

import type {
  OfferingStudentSummaryDto,
  PaginatedResponse,
  TeacherCourseOfferingDto,
} from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';

export default function TeacherCoursesPage() {
  const t = useTranslations('teacher');
  const tc = useTranslations('common');
  const locale = useLocale();
  const [selectedOfferingId, setSelectedOfferingId] = useState<string | null>(null);

  const coursesQuery = useQuery({
    queryKey: ['teacher', 'courses'],
    queryFn: () =>
      apiRequest<PaginatedResponse<TeacherCourseOfferingDto>>('/teacher/courses?limit=50'),
  });

  const rosterQuery = useQuery({
    queryKey: ['teacher', 'offering-students', selectedOfferingId],
    enabled: Boolean(selectedOfferingId),
    queryFn: () =>
      apiRequest<PaginatedResponse<OfferingStudentSummaryDto>>(
        `/teacher/courses/${selectedOfferingId ?? ''}/students?limit=100`,
      ),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#242424]">{t('title')}</h1>
        <p className="text-sm text-[#59564F]">{t('subtitle')}</p>
      </div>

      {coursesQuery.isLoading ? (
        <Card>
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        </Card>
      ) : !coursesQuery.data?.data.length ? (
        <Card>
          <p className="text-sm text-[#59564F]">{t('emptyCourses')}</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {coursesQuery.data.data.map((course) => (
            <Card key={course.offeringId} className="space-y-3 border-t-4 border-t-[#702C36]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-[#702C36]">{course.courseCode}</span>
                  <h2 className="text-lg font-semibold">
                    {locale === 'am' ? course.courseTitleAm : course.courseTitleEn}
                  </h2>
                  <p className="text-xs text-[#59564F]">
                    {locale === 'am' ? course.semesterNameAm : course.semesterNameEn} •{' '}
                    {locale === 'am' ? course.classGroupNameAm : course.classGroupNameEn}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E5DFD3] bg-[#F8F6F0] px-2.5 py-0.5 text-xs">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {course.enrolledCount} {t('enrolledCount')}
                </span>
              </div>

              <Button
                variant="outline"
                onClick={() => {
                  setSelectedOfferingId(course.offeringId);
                }}
              >
                {t('viewStudents')}
              </Button>
            </Card>
          ))}
        </div>
      )}

      {selectedOfferingId ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t('studentsTitle')}</h2>
            <Button
              variant="subtle"
              onClick={() => {
                setSelectedOfferingId(null);
              }}
            >
              {tc('close')}
            </Button>
          </div>
          {rosterQuery.isLoading ? (
            <p className="text-sm text-[#59564F]">{tc('loading')}</p>
          ) : (
            <ul className="divide-y divide-[#E5DFD3] text-sm">
              {rosterQuery.data?.data.map((student) => (
                <li key={student.enrollmentId} className="flex items-center justify-between py-2">
                  <span>
                    {locale === 'am'
                      ? `${student.firstNameAm} ${student.lastNameAm}`
                      : `${student.firstNameEn} ${student.lastNameEn}`}
                  </span>
                  <span className="font-mono text-xs text-[#59564F]">{student.studentCode}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}
