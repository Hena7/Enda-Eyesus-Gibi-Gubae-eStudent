import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { apiRequest } from '@/lib/api-client';
import amMessages from '@/messages/am.json';

import { StudentsWorkspace } from './students-workspace';

jest.mock('next-intl', () => {
  const actual = jest.requireActual<typeof import('next-intl')>('next-intl');
  return {
    ...actual,
    useLocale: () => 'am',
  };
});

jest.mock('@/lib/api-client', () => {
  const actual = jest.requireActual<typeof import('@/lib/api-client')>('@/lib/api-client');
  return {
    ...actual,
    apiRequest: jest.fn(),
    getAccessToken: () => 'mock-token',
    refreshSessionOnce: jest.fn(),
  };
});

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

describe('StudentsWorkspace Admin Register Student form', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('includes service division, university department, study year, dorm block & room when registering a student', async () => {
    mockApiRequest.mockImplementation((endpoint: string, options?: { method?: string }) => {
      if (options?.method === 'POST' && endpoint === '/students') {
        return Promise.resolve({
          student: {
            id: 'stu-new',
            userId: 'usr-new',
            userStatus: 'PENDING_ACTIVATION',
            studentCode: 'EEGG-2026-0099',
            firstNameEn: 'Hanna',
            middleNameEn: null,
            lastNameEn: 'Girma',
            firstNameAm: 'ሐና',
            middleNameAm: null,
            lastNameAm: 'ግርማ',
            gender: 'FEMALE',
            dateOfBirth: null,
            phone: '+251911888999',
            email: null,
            emergencyContactName: null,
            emergencyContactPhone: null,
            serviceDepartment: 'ትምህርት ክፍል',
            universityDepartment: 'Animal Science',
            studyYear: '1ኛ ዓመት',
            dormBlock: 'A',
            dormRoom: '101',
            admissionDate: '2026-09-12',
            enrollmentStatus: 'ACTIVE',
            currentProgramId: null,
            currentProgramNameEn: null,
            currentProgramNameAm: null,
            currentAcademicLevelId: null,
            currentAcademicLevelNameEn: null,
            currentAcademicLevelNameAm: null,
            currentClassGroupId: null,
            currentClassGroupNameEn: null,
            currentClassGroupNameAm: null,
            isArchived: false,
            createdAt: '2026-12-06T00:00:00Z',
          },
          activationCode: 'ABCD123456',
          expiresAt: '2026-12-09T00:00:00Z',
        });
      }
      return Promise.resolve({
        data: [],
        meta: { page: 1, limit: 15, total: 0, totalPages: 1 },
      });
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="am" messages={amMessages}>
          <StudentsWorkspace />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: amMessages.admin.registerStudent }));

    fireEvent.change(screen.getByPlaceholderText('First Name (English)'), {
      target: { value: 'Hanna' },
    });
    fireEvent.change(screen.getByPlaceholderText('Last Name (English, opt.)'), {
      target: { value: 'Girma' },
    });
    fireEvent.change(screen.getByPlaceholderText('ስም (Amharic)'), {
      target: { value: 'ሐና' },
    });
    fireEvent.change(screen.getByPlaceholderText('የአያት ስም (Amharic, opt.)'), {
      target: { value: 'ግርማ' },
    });
    fireEvent.change(screen.getByPlaceholderText('Phone (+251...)'), {
      target: { value: '+251911888999' },
    });

    fireEvent.change(screen.getByLabelText(amMessages.student.serviceDepartmentLabel), {
      target: { value: 'ትምህርት ክፍል' },
    });
    fireEvent.change(screen.getByLabelText(amMessages.student.universityDepartmentLabel), {
      target: { value: 'Animal Science' },
    });
    fireEvent.change(screen.getByLabelText(amMessages.student.studyYearLabel), {
      target: { value: '1ኛ ዓመት' },
    });
    fireEvent.change(screen.getByLabelText(amMessages.student.dormBlockLabel), {
      target: { value: 'A' },
    });
    fireEvent.change(screen.getByLabelText(amMessages.student.dormRoomLabel), {
      target: { value: '101' },
    });

    fireEvent.click(screen.getByRole('button', { name: amMessages.common.save }));

    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith('/students', {
        method: 'POST',
        body: expect.objectContaining({
          firstNameEn: 'Hanna',
          lastNameEn: 'Girma',
          firstNameAm: 'ሐና',
          lastNameAm: 'ግርማ',
          phone: '+251911888999',
          serviceDepartment: 'ትምህርት ክፍል',
          universityDepartment: 'Animal Science',
          studyYear: '1ኛ ዓመት',
          dormBlock: 'A',
          dormRoom: '101',
        }),
      });
    });

    expect(await screen.findByText('ABCD123456')).toBeInTheDocument();
  });
});
