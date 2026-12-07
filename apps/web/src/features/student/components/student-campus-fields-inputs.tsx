'use client';

import {
  STUDENT_SERVICE_DEPARTMENT_OPTIONS,
  STUDENT_STUDY_YEAR_OPTIONS,
  STUDENT_UNIVERSITY_DEPARTMENT_OPTIONS,
} from '@estudent/contracts';
import { useLocale, useTranslations } from 'next-intl';

const OTHER_SENTINEL = '__OTHER__';

export interface CampusServiceFieldValues {
  serviceDepartment: string;
  universityDepartment: string;
  studyYear: string;
  dormBlock: string;
  dormRoom: string;
}

export function StudentCampusFieldsInputs({
  value,
  onChange,
  idPrefix = 'student',
}: {
  value: CampusServiceFieldValues;
  onChange: (next: CampusServiceFieldValues) => void;
  idPrefix?: string;
}) {
  const ts = useTranslations('student');
  const isAm = useLocale() === 'am';

  const isKnownService =
    !value.serviceDepartment ||
    STUDENT_SERVICE_DEPARTMENT_OPTIONS.some((opt) => opt.value === value.serviceDepartment);
  const serviceSelectValue = isKnownService ? value.serviceDepartment : OTHER_SENTINEL;

  const isKnownDept =
    !value.universityDepartment ||
    STUDENT_UNIVERSITY_DEPARTMENT_OPTIONS.includes(value.universityDepartment);
  const deptSelectValue = isKnownDept ? value.universityDepartment : OTHER_SENTINEL;

  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor={`${idPrefix}-service-dept`}
          className="mb-1.5 block text-sm font-medium text-[#242424]"
        >
          {ts('serviceDepartmentLabel')}
        </label>
        <select
          id={`${idPrefix}-service-dept`}
          value={serviceSelectValue}
          onChange={(e) => {
            const selected = e.target.value;
            onChange({
              ...value,
              serviceDepartment: selected === OTHER_SENTINEL ? ' ' : selected,
            });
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
        {!isKnownService ? (
          <input
            type="text"
            value={value.serviceDepartment === ' ' ? '' : value.serviceDepartment}
            onChange={(e) => {
              onChange({
                ...value,
                serviceDepartment: e.target.value.length > 0 ? e.target.value : ' ',
              });
            }}
            placeholder={ts('otherServicePlaceholder')}
            maxLength={120}
            className="mt-2 min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
          />
        ) : null}
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-university-dept`}
          className="mb-1.5 block text-sm font-medium text-[#242424]"
        >
          {ts('universityDepartmentLabel')}
        </label>
        <select
          id={`${idPrefix}-university-dept`}
          value={deptSelectValue}
          onChange={(e) => {
            const selected = e.target.value;
            onChange({
              ...value,
              universityDepartment: selected === OTHER_SENTINEL ? ' ' : selected,
            });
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
        {!isKnownDept ? (
          <input
            type="text"
            value={value.universityDepartment === ' ' ? '' : value.universityDepartment}
            onChange={(e) => {
              onChange({
                ...value,
                universityDepartment: e.target.value.length > 0 ? e.target.value : ' ',
              });
            }}
            placeholder={ts('otherDepartmentPlaceholder')}
            maxLength={150}
            className="mt-2 min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
          />
        ) : null}
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-study-year`}
          className="mb-1.5 block text-sm font-medium text-[#242424]"
        >
          {ts('studyYearLabel')}
        </label>
        <select
          id={`${idPrefix}-study-year`}
          value={value.studyYear}
          onChange={(e) => {
            onChange({ ...value, studyYear: e.target.value });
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
            htmlFor={`${idPrefix}-dorm-block`}
            className="mb-1.5 block text-sm font-medium text-[#242424]"
          >
            {ts('dormBlockLabel')}
          </label>
          <input
            id={`${idPrefix}-dorm-block`}
            type="text"
            value={value.dormBlock}
            onChange={(e) => {
              onChange({ ...value, dormBlock: e.target.value });
            }}
            placeholder={ts('dormBlockPlaceholder')}
            maxLength={40}
            className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-dorm-room`}
            className="mb-1.5 block text-sm font-medium text-[#242424]"
          >
            {ts('dormRoomLabel')}
          </label>
          <input
            id={`${idPrefix}-dorm-room`}
            type="text"
            value={value.dormRoom}
            onChange={(e) => {
              onChange({ ...value, dormRoom: e.target.value });
            }}
            placeholder={ts('dormRoomPlaceholder')}
            maxLength={40}
            className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm focus:border-[#702C36] focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
