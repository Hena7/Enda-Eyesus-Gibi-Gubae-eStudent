'use client';

import {
  STUDENT_SERVICE_DEPARTMENT_OPTIONS,
  STUDENT_STUDY_YEAR_OPTIONS,
  STUDENT_UNIVERSITY_DEPARTMENT_OPTIONS,
  type PaginatedResponse,
  type StudentEnrolledCourseDto,
  type StudentProfileDetailDto,
  type UpdateMyStudentProfileRequest,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CheckCircle2, Save, User } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';

const OTHER_SENTINEL = '__OTHER__';

export function StudentProfileView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['student', 'me', 'profile'],
    queryFn: () => apiRequest<StudentProfileDetailDto>('/me/profile'),
  });

  const p = profileQuery.data;

  const [serviceSelect, setServiceSelect] = useState('');
  const [serviceCustom, setServiceCustom] = useState('');
  const [deptSelect, setDeptSelect] = useState('');
  const [deptCustom, setDeptCustom] = useState('');
  const [studyYear, setStudyYear] = useState('');
  const [dormBlock, setDormBlock] = useState('');
  const [dormRoom, setDormRoom] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!p) return;

    const svc = p.serviceDepartment ?? '';
    const isKnownSvc = STUDENT_SERVICE_DEPARTMENT_OPTIONS.some((opt) => opt.value === svc);
    if (!svc) {
      setServiceSelect('');
      setServiceCustom('');
    } else if (isKnownSvc) {
      setServiceSelect(svc);
      setServiceCustom('');
    } else {
      setServiceSelect(OTHER_SENTINEL);
      setServiceCustom(svc);
    }

    const dept = p.universityDepartment ?? '';
    const isKnownDept = STUDENT_UNIVERSITY_DEPARTMENT_OPTIONS.includes(dept);
    if (!dept) {
      setDeptSelect('');
      setDeptCustom('');
    } else if (isKnownDept) {
      setDeptSelect(dept);
      setDeptCustom('');
    } else {
      setDeptSelect(OTHER_SENTINEL);
      setDeptCustom(dept);
    }

    setStudyYear(p.studyYear ?? '');
    setDormBlock(p.dormBlock ?? '');
    setDormRoom(p.dormRoom ?? '');
    setEmergencyContactName(p.emergencyContactName ?? '');
    setEmergencyContactPhone(p.emergencyContactPhone ?? '');
  }, [p]);

  const updateProfileMutation = useMutation({
    mutationFn: (payload: UpdateMyStudentProfileRequest) =>
      apiRequest<StudentProfileDetailDto>('/me/profile', {
        method: 'PATCH',
        body: payload,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['student', 'me', 'profile'], updated);
      setSaveError(null);
      setSaveMessage(ts('profileSaved'));
    },
    onError: (err) => {
      setSaveMessage(null);
      setSaveError(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setSaveMessage(null);
    setSaveError(null);

    const resolvedService =
      serviceSelect === OTHER_SENTINEL ? serviceCustom.trim() : serviceSelect.trim();
    const resolvedDept = deptSelect === OTHER_SENTINEL ? deptCustom.trim() : deptSelect.trim();

    updateProfileMutation.mutate({
      serviceDepartment: resolvedService || null,
      universityDepartment: resolvedDept || null,
      studyYear: studyYear.trim() || null,
      dormBlock: dormBlock.trim() || null,
      dormRoom: dormRoom.trim() || null,
      emergencyContactName: emergencyContactName.trim() || null,
      emergencyContactPhone: emergencyContactPhone.trim() || null,
    });
  };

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
        <>
          <Card className="space-y-4 border-t-4 border-t-[#702C36]">
            <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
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

          <Card className="space-y-4 border-t-4 border-t-[#B08D48]">
            <div>
              <h2 className="text-lg font-semibold text-[#242424]">{ts('campusSectionTitle')}</h2>
              <p className="text-xs text-[#59564F]">{ts('campusSectionSubtitle')}</p>
            </div>

            {saveError ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                {saveError}
              </div>
            ) : null}

            {saveMessage ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{saveMessage}</span>
              </div>
            ) : null}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label
                  htmlFor="student-service-dept"
                  className="mb-1.5 block text-sm font-medium text-[#242424]"
                >
                  {ts('serviceDepartmentLabel')}
                </label>
                <select
                  id="student-service-dept"
                  value={serviceSelect}
                  onChange={(e) => {
                    setServiceSelect(e.target.value);
                  }}
                  className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                >
                  <option value="">{ts('selectOption')}</option>
                  {STUDENT_SERVICE_DEPARTMENT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {isAm ? opt.labelAm : opt.labelEn}
                    </option>
                  ))}
                  <option value={OTHER_SENTINEL}>{ts('otherOption')}</option>
                </select>
                {serviceSelect === OTHER_SENTINEL ? (
                  <input
                    type="text"
                    value={serviceCustom}
                    onChange={(e) => {
                      setServiceCustom(e.target.value);
                    }}
                    placeholder={ts('otherServicePlaceholder')}
                    maxLength={120}
                    className="mt-2 min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                  />
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="student-university-dept"
                  className="mb-1.5 block text-sm font-medium text-[#242424]"
                >
                  {ts('universityDepartmentLabel')}
                </label>
                <select
                  id="student-university-dept"
                  value={deptSelect}
                  onChange={(e) => {
                    setDeptSelect(e.target.value);
                  }}
                  className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                >
                  <option value="">{ts('selectOption')}</option>
                  {STUDENT_UNIVERSITY_DEPARTMENT_OPTIONS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                  <option value={OTHER_SENTINEL}>{ts('otherOption')}</option>
                </select>
                {deptSelect === OTHER_SENTINEL ? (
                  <input
                    type="text"
                    value={deptCustom}
                    onChange={(e) => {
                      setDeptCustom(e.target.value);
                    }}
                    placeholder={ts('otherDepartmentPlaceholder')}
                    maxLength={150}
                    className="mt-2 min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                  />
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="student-study-year"
                  className="mb-1.5 block text-sm font-medium text-[#242424]"
                >
                  {ts('studyYearLabel')}
                </label>
                <select
                  id="student-study-year"
                  value={studyYear}
                  onChange={(e) => {
                    setStudyYear(e.target.value);
                  }}
                  className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                >
                  <option value="">{ts('selectOption')}</option>
                  {STUDENT_STUDY_YEAR_OPTIONS.map((yr) => (
                    <option key={yr.value} value={yr.value}>
                      {isAm ? yr.labelAm : yr.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="student-dorm-block"
                    className="mb-1.5 block text-sm font-medium text-[#242424]"
                  >
                    {ts('dormBlockLabel')}
                  </label>
                  <input
                    id="student-dorm-block"
                    type="text"
                    value={dormBlock}
                    onChange={(e) => {
                      setDormBlock(e.target.value);
                    }}
                    placeholder={ts('dormBlockPlaceholder')}
                    maxLength={40}
                    className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-dorm-room"
                    className="mb-1.5 block text-sm font-medium text-[#242424]"
                  >
                    {ts('dormRoomLabel')}
                  </label>
                  <input
                    id="student-dorm-room"
                    type="text"
                    value={dormRoom}
                    onChange={(e) => {
                      setDormRoom(e.target.value);
                    }}
                    placeholder={ts('dormRoomPlaceholder')}
                    maxLength={40}
                    className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 border-t border-[#E5DFD3] pt-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="student-emergency-name"
                    className="mb-1.5 block text-sm font-medium text-[#242424]"
                  >
                    {ts('emergencyContactNameLabel')}
                  </label>
                  <input
                    id="student-emergency-name"
                    type="text"
                    value={emergencyContactName}
                    onChange={(e) => {
                      setEmergencyContactName(e.target.value);
                    }}
                    maxLength={150}
                    className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="student-emergency-phone"
                    className="mb-1.5 block text-sm font-medium text-[#242424]"
                  >
                    {ts('emergencyContactPhoneLabel')}
                  </label>
                  <input
                    id="student-emergency-phone"
                    type="text"
                    value={emergencyContactPhone}
                    onChange={(e) => {
                      setEmergencyContactPhone(e.target.value);
                    }}
                    maxLength={32}
                    className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={updateProfileMutation.isPending}>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  <span>{ts('saveProfileButton')}</span>
                </Button>
              </div>
            </form>
          </Card>
        </>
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
