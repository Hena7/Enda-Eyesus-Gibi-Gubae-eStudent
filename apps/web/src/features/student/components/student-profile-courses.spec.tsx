import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { apiRequest } from '@/lib/api-client';
import amMessages from '@/messages/am.json';

import { StudentProfileView } from './student-profile-courses';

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
  };
});

const mockApiRequest = apiRequest as jest.MockedFunction<typeof apiRequest>;

describe('StudentProfileView campus & service self-service fields', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders service division, university department, study year, dorm block & room and saves via PATCH /me/profile', async () => {
    const baseProfile = {
      id: 'stu-1',
      studentCode: 'EEGG-2026-0001',
      firstNameEn: 'Selam',
      middleNameEn: null,
      lastNameEn: 'Bekele',
      firstNameAm: 'ሰላም',
      middleNameAm: null,
      lastNameAm: 'በቀለ',
      gender: 'FEMALE',
      dateOfBirth: null,
      phone: '+251911000222',
      email: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
      serviceDepartment: 'ትምህርት ክፍል',
      universityDepartment: 'Animal Science',
      studyYear: '1ኛ ዓመት',
      dormBlock: '',
      dormRoom: '',
      admissionDate: '2026-09-12T00:00:00.000Z',
      enrollmentStatus: 'ACTIVE',
      currentProgram: null,
      currentAcademicLevel: null,
      currentClassGroup: null,
    };

    mockApiRequest
      .mockResolvedValueOnce(baseProfile)
      .mockResolvedValueOnce({ ...baseProfile, dormBlock: 'A', dormRoom: '101' });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <NextIntlClientProvider locale="am" messages={amMessages}>
          <StudentProfileView />
        </NextIntlClientProvider>
      </QueryClientProvider>,
    );

    const serviceSelect = await screen.findByLabelText(amMessages.student.serviceDepartmentLabel);
    const deptSelect = screen.getByLabelText(amMessages.student.universityDepartmentLabel);
    const yearSelect = screen.getByLabelText(amMessages.student.studyYearLabel);
    const dormBlockInput = screen.getByLabelText(amMessages.student.dormBlockLabel);
    const dormRoomInput = screen.getByLabelText(amMessages.student.dormRoomLabel);

    expect((serviceSelect as HTMLSelectElement).value).toBe('ትምህርት ክፍል');
    expect((deptSelect as HTMLSelectElement).value).toBe('Animal Science');
    expect((yearSelect as HTMLSelectElement).value).toBe('1ኛ ዓመት');
    expect(dormBlockInput).toHaveAttribute('placeholder', 'ለምሳሌ፦ A');
    expect(dormRoomInput).toHaveAttribute('placeholder', 'ለምሳሌ፦ 101');

    fireEvent.change(dormBlockInput, { target: { value: 'A' } });
    fireEvent.change(dormRoomInput, { target: { value: '101' } });
    fireEvent.click(screen.getByRole('button', { name: amMessages.student.saveProfileButton }));

    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith('/me/profile', {
        method: 'PATCH',
        body: expect.objectContaining({
          serviceDepartment: 'ትምህርት ክፍል',
          universityDepartment: 'Animal Science',
          studyYear: '1ኛ ዓመት',
          dormBlock: 'A',
          dormRoom: '101',
        }),
      });
    });

    expect(await screen.findByText(amMessages.student.profileSaved)).toBeInTheDocument();
  });
});
